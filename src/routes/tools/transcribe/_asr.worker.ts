/// <reference lib="webworker" />
import { getModelSpec, type AsrModelSpec, type TranscriptWord } from "./_models.ts";

const ORT_CDN_PARAKEET = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.24.1/dist/";
const TF_WASM_CDN = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.0-dev.20260914-8d85527a0/dist/";

type WorkerRequest =
  | { type: "load"; modelId: string; preferWebgpu: boolean }
  | { type: "transcribe"; requestId: number; pcm: Float32Array; language?: string; returnTimestamps?: boolean }
  | { type: "check-cache"; modelId: string }
  | { type: "clear-cache"; modelId: string }
  | { type: "dispose" };

const SAMPLE_RATE = 16_000;

let activeSpec: AsrModelSpec | null = null;
let activeBackend = "wasm";
let tfPipeline: any = null;
let parakeetModel: any = null;

async function probeWebGpu(): Promise<{ available: boolean; hasF16: boolean }> {
  try {
    const gpu = (self as unknown as { navigator?: { gpu?: { requestAdapter: () => Promise<{ features?: Set<string> } | null> } } }).navigator?.gpu;
    if (!gpu) return { available: false, hasF16: false };
    const adapter = await gpu.requestAdapter();
    if (!adapter) return { available: false, hasF16: false };
    return { available: true, hasF16: !!adapter.features?.has("shader-f16") };
  } catch {
    return { available: false, hasF16: false };
  }
}

/**
 * Find the quietest 40ms window within [targetIdx - searchHalf, targetIdx + searchHalf]
 * so manual chunk splits land on natural pauses instead of mid-word.
 */
function findLowestRmsSplit(pcm: Float32Array, targetIdx: number, searchHalf = 2 * SAMPLE_RATE): number {
  const win = Math.round(0.04 * SAMPLE_RATE); // 40ms
  const start = Math.max(win, targetIdx - searchHalf);
  const end = Math.min(pcm.length - win, targetIdx + searchHalf);
  if (end <= start) return Math.min(pcm.length, targetIdx);

  let bestIdx = targetIdx;
  let bestEnergy = Number.POSITIVE_INFINITY;
  const step = Math.round(0.02 * SAMPLE_RATE);

  for (let i = start; i <= end; i += step) {
    let sum = 0;
    for (let j = 0; j < win; j++) {
      const s = pcm[i + j];
      sum += s * s;
    }
    if (sum < bestEnergy) {
      bestEnergy = sum;
      bestIdx = i + Math.floor(win / 2);
    }
  }
  return bestIdx;
}

async function disposeActive() {
  if (tfPipeline?.dispose) {
    try {
      await tfPipeline.dispose();
    } catch {}
  }
  tfPipeline = null;
  parakeetModel = null;
  activeSpec = null;
}

async function loadModel(spec: AsrModelSpec, preferWebgpu: boolean) {
  await disposeActive();

  const gpu = preferWebgpu ? await probeWebGpu() : { available: false, hasF16: false };
  const useWebgpu = preferWebgpu && gpu.available;

  if (spec.engine === "transformers") {
    const { pipeline, env } = await import("@huggingface/transformers");
    env.allowLocalModels = false;
    if (env.backends?.onnx?.wasm) {
      env.backends.onnx.wasm.wasmPaths = TF_WASM_CDN;
    }

    const device = useWebgpu ? "webgpu" : "wasm";
    let dtype: any;
    if (spec.isWhisper) {
      dtype = useWebgpu
        ? { encoder_model: gpu.hasF16 ? "fp16" : "fp32", decoder_model_merged: "q4" }
        : "q8";
    } else {
      // Moonshine ONNX
      dtype = useWebgpu
        ? { encoder_model: "fp32", decoder_model_merged: "q4" }
        : "q8";
    }

    activeBackend = `${device}${useWebgpu && gpu.hasF16 ? " (f16)" : ""}`;

    tfPipeline = await pipeline("automatic-speech-recognition", spec.repoOrKey, {
      device,
      dtype,
      progress_callback: (ev: any) => {
        if (!ev) return;
        if (ev.status === "progress" || ev.status === "initiate" || ev.status === "done") {
          const loaded = typeof ev.loaded === "number" ? ev.loaded : 0;
          const total = typeof ev.total === "number" ? ev.total : 0;
          const percent = typeof ev.progress === "number" ? ev.progress : total > 0 ? (loaded / total) * 100 : 0;
          self.postMessage({
            type: "progress",
            file: ev.file ?? spec.repoOrKey,
            loaded,
            total,
            percent,
            status: ev.status,
          });
        }
      },
    });
    activeSpec = spec;
    self.postMessage({ type: "loaded", modelId: spec.id, backend: activeBackend });
    return;
  }

  if (spec.engine === "parakeet") {
    const { fromHub } = await import("parakeet.js");
    const backend = useWebgpu ? "webgpu" : "wasm";
    const encoderQuant = useWebgpu ? (gpu.hasF16 ? "fp16" : "fp32") : "int8";
    activeBackend = useWebgpu ? `webgpu-hybrid (${encoderQuant} enc + int8 dec)` : "wasm (int8)";

    parakeetModel = await fromHub(spec.repoOrKey, {
      backend,
      encoderQuant,
      decoderQuant: "int8",
      preprocessorBackend: "js",
      wasmPaths: ORT_CDN_PARAKEET,
      progress: (p) => {
        const percent = p.total > 0 ? (p.loaded / p.total) * 100 : 0;
        self.postMessage({
          type: "progress",
          file: p.file,
          loaded: p.loaded,
          total: p.total,
          percent,
          status: "progress",
        });
      },
    });
    activeSpec = spec;
    self.postMessage({ type: "loaded", modelId: spec.id, backend: activeBackend });
    return;
  }

  throw new Error(`Engine "${spec.engine}" runs on the main thread, not in the worker.`);
}

async function transcribePcm(
  requestId: number,
  pcm: Float32Array,
  language?: string,
  returnTimestamps = true,
) {
  if (!activeSpec) throw new Error("No model loaded in worker.");
  const audioDurationSec = pcm.length / SAMPLE_RATE;
  const t0 = performance.now();

  if (activeSpec.engine === "transformers" && tfPipeline) {
    if (activeSpec.isWhisper) {
      const opts: Record<string, any> = {
        chunk_length_s: 30,
        stride_length_s: 5,
        return_timestamps: returnTimestamps ? "word" : false,
      };
      if (language && language !== "auto") {
        opts.language = language;
        opts.task = "transcribe";
      }

      const output = await tfPipeline(pcm, opts);
      const inferenceMs = performance.now() - t0;
      const words: TranscriptWord[] = Array.isArray(output?.chunks)
        ? output.chunks
            .filter((c: any) => typeof c?.text === "string" && c.text.trim())
            .map((c: any) => ({
              text: c.text.trim(),
              start: Array.isArray(c.timestamp) && typeof c.timestamp[0] === "number" ? c.timestamp[0] : 0,
              end: Array.isArray(c.timestamp) && typeof c.timestamp[1] === "number" ? c.timestamp[1] : 0,
            }))
        : [];

      self.postMessage({
        type: "result",
        requestId,
        result: {
          text: String(output?.text ?? "").trim(),
          words,
          audioDurationSec,
          inferenceMs,
          rtf: audioDurationSec > 0 ? inferenceMs / 1000 / audioDurationSec : 0,
          backend: activeBackend,
        },
      });
      return;
    }

    // Moonshine ONNX:
    // 1) Override Transformers.js's Math.floor(sec) * 6 default (which yields 0 tokens for <1s clips).
    // 2) Split >20s recordings at lowest-RMS pause dips around 18s (±2s) to stay inside Moonshine's training distribution.
    const maxSingleSamples = 20 * SAMPLE_RATE;
    const targetStepSamples = 18 * SAMPLE_RATE;
    const parts: string[] = [];

    let offset = 0;
    while (offset < pcm.length) {
      let nextEnd = pcm.length;
      if (pcm.length - offset > maxSingleSamples) {
        nextEnd = findLowestRmsSplit(pcm, offset + targetStepSamples, 2 * SAMPLE_RATE);
        if (nextEnd <= offset + SAMPLE_RATE) nextEnd = Math.min(pcm.length, offset + targetStepSamples);
      }
      const slice = pcm.subarray(offset, nextEnd);
      offset = nextEnd;
      if (slice.length < Math.round(0.25 * SAMPLE_RATE)) continue;

      const sliceSec = slice.length / SAMPLE_RATE;
      const maxNewTokens = Math.max(16, Math.ceil(sliceSec * 6.5));
      const out = await tfPipeline(slice, { max_new_tokens: maxNewTokens });
      if (out?.text) parts.push(String(out.text).trim());
    }

    const inferenceMs = performance.now() - t0;
    self.postMessage({
      type: "result",
      requestId,
      result: {
        text: parts.join(" ").trim(),
        words: [],
        audioDurationSec,
        inferenceMs,
        rtf: audioDurationSec > 0 ? inferenceMs / 1000 / audioDurationSec : 0,
        backend: activeBackend,
      },
    });
    return;
  }

  if (activeSpec.engine === "parakeet" && parakeetModel) {
    // Engage sentence-aware windowing >60s with explicit chunkLengthS=60 (default 180s can OOM browser WebGPU/WASM)
    const useLong = audioDurationSec > 60 && typeof parakeetModel.transcribeLongAudio === "function";
    const out = useLong
      ? await parakeetModel.transcribeLongAudio(pcm, SAMPLE_RATE, {
          chunkLengthS: 60,
          returnTimestamps,
          returnConfidences: true,
        })
      : await parakeetModel.transcribe(pcm, SAMPLE_RATE, {
          returnTimestamps,
          returnConfidences: true,
        });

    const inferenceMs = performance.now() - t0;
    const rawWords = Array.isArray(out?.words) ? out.words : [];
    const words: TranscriptWord[] = rawWords
      .filter((w: any) => typeof w?.text === "string" && w.text.trim())
      .map((w: any) => ({
        text: w.text.trim(),
        start: typeof w.start_time === "number" ? w.start_time : 0,
        end: typeof w.end_time === "number" ? w.end_time : 0,
        confidence: typeof w.confidence === "number" ? w.confidence : undefined,
      }));

    // Note: transcribe() returns `utterance_text`, transcribeLongAudio() returns `text`!
    const text = String(out?.utterance_text ?? out?.text ?? "").trim();

    self.postMessage({
      type: "result",
      requestId,
      result: {
        text,
        words,
        audioDurationSec,
        inferenceMs,
        rtf: audioDurationSec > 0 ? inferenceMs / 1000 / audioDurationSec : 0,
        backend: activeBackend,
      },
    });
    return;
  }

  throw new Error("Active engine is not ready.");
}

self.addEventListener("message", async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  try {
    if (msg.type === "load") {
      await loadModel(getModelSpec(msg.modelId), msg.preferWebgpu);
    } else if (msg.type === "transcribe") {
      await transcribePcm(msg.requestId, msg.pcm, msg.language, msg.returnTimestamps);
    } else if (msg.type === "check-cache") {
      const spec = getModelSpec(msg.modelId);
      if (spec.engine === "transformers") {
        const { ModelRegistry } = await import("@huggingface/transformers");
        const cached = await ModelRegistry.is_pipeline_cached("automatic-speech-recognition", spec.repoOrKey);
        self.postMessage({ type: "cache-status", modelId: msg.modelId, cached });
      } else {
        self.postMessage({ type: "cache-status", modelId: msg.modelId, cached: null });
      }
    } else if (msg.type === "clear-cache") {
      const spec = getModelSpec(msg.modelId);
      if (spec.engine === "transformers") {
        const { ModelRegistry } = await import("@huggingface/transformers");
        await ModelRegistry.clear_pipeline_cache("automatic-speech-recognition", spec.repoOrKey);
      }
      self.postMessage({ type: "cache-cleared", modelId: msg.modelId });
    } else if (msg.type === "dispose") {
      await disposeActive();
      self.postMessage({ type: "disposed" });
    }
  } catch (err: any) {
    self.postMessage({
      type: "error",
      requestId: "requestId" in msg ? msg.requestId : undefined,
      message: err?.message || String(err),
    });
  }
});
