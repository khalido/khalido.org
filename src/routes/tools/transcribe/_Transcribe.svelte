<script lang="ts">
  import { onMount } from "svelte";
  import { Select, ToggleGroup } from "bits-ui";
  import DrawableCanvas from "#lib/components/DrawableCanvas.svelte";
  import type { CanvasDrawInfo } from "#lib/html-in-canvas.ts";
  import {
    ASR_MODELS,
    DEFAULT_MODEL_ID,
    getModelSpec,
    type AsrRun,
    type LoadProgress,
    type TranscriptResult,
  } from "./_models.ts";
  import {
    TARGET_SAMPLE_RATE,
    computePeaks,
    concatFloat32,
    createMicWorkletUrl,
    decodeFileToMono16k,
    downloadText,
    encodeWav,
    formatClock,
    formatTimestamp,
    resampleMono,
    toSrt,
  } from "./_audio.ts";

  type InputMode = "mic" | "file";
  type MicMode = "live" | "record";

  // Model & runtime state
  let selectedModelId = $state(DEFAULT_MODEL_ID);
  let loadedModelId = $state<string | null>(null);
  let loadedBackend = $state("");
  let preferWebgpu = $state(true);
  let hasWebgpu = $state(false);
  let language = $state("auto");
  let isLoadingModel = $state(false);
  let loadProgress = $state<LoadProgress | null>(null);
  let modelCached = $state<boolean | null>(null);
  let error = $state("");

  // Mode & HTML-in-Canvas state
  let mode = $state<InputMode>("mic");
  let micMode = $state<MicMode>("live");
  let htmlInCanvasSupported = $state(false);
  let stageCanvas: DrawableCanvas | undefined = $state();
  let stageBadgeEl: HTMLDivElement | undefined = $state();
  let tentativePillEl: HTMLDivElement | undefined = $state();

  // Worker & main-thread MoonshineJS instances
  let worker: Worker | null = null;
  let nextReqId = 1;
  const pendingRequests = new Map<
    number,
    { resolve: (r: TranscriptResult) => void; reject: (e: Error) => void }
  >();
  let moonshineModel: any = null;
  let moonshineLoadedKey: string | null = null;
  let moonshineMic: any = null;

  // File mode state
  let audioFile = $state<File | null>(null);
  let audioUrl = $state<string | null>(null);
  let audioEl: HTMLAudioElement | undefined = $state();
  let decodedPcm = $state<Float32Array | null>(null);
  let decodedPeaks = $state<Float32Array>(new Float32Array(0));
  let audioDurationSec = $state(0);
  let currentTime = $state(0);
  let isPlaying = $state(false);
  let isDecoding = $state(false);
  let isTranscribing = $state(false);
  let isDragOver = $state(false);

  // Live Mic / Record mode state
  let isRecording = $state(false);
  let micRmsHistory = $state<number[]>(new Array(96).fill(0));
  let speechThreshold = $state(0.015);
  let tentativeText = $state("");
  let committedSegments = $state<
    { id: number; text: string; durationSec: number; inferenceMs: number; at: string }[]
  >([]);
  let utteranceSeconds = $state(0);
  let recordingSeconds = $state(0);
  let micStateLabel = $state<"idle" | "listening" | "speaking" | "transcribing" | "recording">("idle");

  // Mic capture handles (non-reactive internals)
  let micStream: MediaStream | null = null;
  let micCtx: AudioContext | null = null;
  let micWorkletUrl: string | null = null;
  let micChunks: Float32Array[] = [];
  let micAllChunks: Float32Array[] = [];
  let micSampleCount = 0;
  let hasSpeechInUtterance = false;
  let lastSpeechAt = 0;
  let lastReprocessAt = 0;
  let micInFlight = false;
  let micTimer: ReturnType<typeof setInterval> | undefined;
  let segSeq = 1;

  // Results & comparison runs
  let runs = $state<AsrRun[]>([]);
  let activeRunId = $state<string | null>(null);
  let copiedId = $state<string | null>(null);

  const selectedSpec = $derived(getModelSpec(selectedModelId));
  const isModelReady = $derived(loadedModelId === selectedModelId);
  const activeRun = $derived(runs.find((r) => r.id === activeRunId) ?? runs[0] ?? null);

  const combinedMicText = $derived(
    [...committedSegments.map((s) => s.text), tentativeText.trim()].filter(Boolean).join(" "),
  );

  function ensureWorker(): Worker {
    if (worker) return worker;
    worker = new Worker(new URL("./_asr.worker.ts", import.meta.url), { type: "module" });
    worker.addEventListener("message", (ev: MessageEvent<any>) => {
      const msg = ev.data;
      if (msg.type === "progress") {
        loadProgress = {
          file: msg.file,
          loaded: msg.loaded,
          total: msg.total,
          percent: msg.percent,
          status: msg.status,
        };
      } else if (msg.type === "loaded") {
        loadedModelId = msg.modelId;
        loadedBackend = msg.backend;
        isLoadingModel = false;
        loadProgress = null;
        modelCached = true;
      } else if (msg.type === "result") {
        const p = pendingRequests.get(msg.requestId);
        if (p) {
          pendingRequests.delete(msg.requestId);
          p.resolve(msg.result);
        }
      } else if (msg.type === "cache-status") {
        if (msg.modelId === selectedModelId) modelCached = msg.cached;
      } else if (msg.type === "cache-cleared") {
        if (msg.modelId === selectedModelId) modelCached = false;
      } else if (msg.type === "error") {
        if (msg.requestId && pendingRequests.has(msg.requestId)) {
          const p = pendingRequests.get(msg.requestId)!;
          pendingRequests.delete(msg.requestId);
          p.reject(new Error(msg.message));
        } else {
          isLoadingModel = false;
          loadProgress = null;
          error = msg.message || "Worker error";
        }
      }
    });
    return worker;
  }

  onMount(() => {
    hasWebgpu = typeof navigator !== "undefined" && "gpu" in navigator;
    if (!hasWebgpu) preferWebgpu = false;
    checkCacheStatus(selectedModelId);

    return () => {
      stopMic();
      worker?.terminate();
      worker = null;
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  });

  function checkCacheStatus(modelId: string) {
    const spec = getModelSpec(modelId);
    if (spec.engine === "transformers") {
      modelCached = null;
      ensureWorker().postMessage({ type: "check-cache", modelId });
    } else {
      modelCached = null;
    }
  }

  function clearSelectedCache() {
    if (selectedSpec.engine !== "transformers") return;
    ensureWorker().postMessage({ type: "clear-cache", modelId: selectedModelId });
  }

  async function loadSelectedModel(): Promise<boolean> {
    if (loadedModelId === selectedModelId) return true;
    error = "";
    isLoadingModel = true;
    loadProgress = {
      file: selectedSpec.repoOrKey,
      loaded: 0,
      total: 0,
      percent: 0,
      status: "initiate",
    };

    try {
      if (selectedSpec.engine === "moonshine-js") {
        const Moonshine = await import("@moonshine-ai/moonshine-js");
        if (moonshineLoadedKey !== selectedSpec.repoOrKey || !moonshineModel) {
          moonshineModel = new Moonshine.MoonshineModel(selectedSpec.repoOrKey);
          await moonshineModel.loadModel();
          moonshineLoadedKey = selectedSpec.repoOrKey;
        }
        loadedModelId = selectedSpec.id;
        loadedBackend = "wasm (MoonshineJS)";
        isLoadingModel = false;
        loadProgress = null;
        return true;
      }

      const w = ensureWorker();
      await new Promise<void>((resolve, reject) => {
        const onMsg = (ev: MessageEvent<any>) => {
          if (ev.data?.type === "loaded" && ev.data.modelId === selectedSpec.id) {
            w.removeEventListener("message", onMsg);
            resolve();
          } else if (ev.data?.type === "error" && !ev.data.requestId) {
            w.removeEventListener("message", onMsg);
            reject(new Error(ev.data.message));
          }
        };
        w.addEventListener("message", onMsg);
        w.postMessage({
          type: "load",
          modelId: selectedSpec.id,
          preferWebgpu: preferWebgpu && hasWebgpu,
        });
      });
      return true;
    } catch (e: any) {
      error = e?.message || "Failed to load model";
      isLoadingModel = false;
      loadProgress = null;
      return false;
    }
  }

  async function runInferenceOnPcm(
    pcm: Float32Array,
    returnTimestamps = true,
  ): Promise<TranscriptResult> {
    const spec = selectedSpec;
    if (spec.engine === "moonshine-js") {
      if (!moonshineModel || moonshineLoadedKey !== spec.repoOrKey) {
        const ok = await loadSelectedModel();
        if (!ok) throw new Error("MoonshineJS failed to load.");
      }
      const duration = pcm.length / TARGET_SAMPLE_RATE;
      const t0 = performance.now();
      const chunkSamples = 20 * TARGET_SAMPLE_RATE;
      const parts: string[] = [];
      for (let off = 0; off < pcm.length; off += chunkSamples) {
        const slice = pcm.subarray(off, Math.min(pcm.length, off + chunkSamples));
        if (slice.length < 1600) continue;
        const txt = await moonshineModel.generate(slice);
        if (txt) parts.push(String(txt).trim());
      }
      const inferenceMs = performance.now() - t0;
      return {
        text: parts.join(" ").trim(),
        words: [],
        audioDurationSec: duration,
        inferenceMs,
        rtf: duration > 0 ? inferenceMs / 1000 / duration : 0,
        backend: "wasm (MoonshineJS)",
      };
    }

    const w = ensureWorker();
    const requestId = nextReqId++;
    const copy = pcm.slice();
    return new Promise<TranscriptResult>((resolve, reject) => {
      pendingRequests.set(requestId, { resolve, reject });
      w.postMessage(
        {
          type: "transcribe",
          requestId,
          pcm: copy,
          language,
          returnTimestamps: returnTimestamps && spec.timestamps,
        },
        [copy.buffer],
      );
    });
  }

  // ---- File handling ----

  async function handleFile(file: File) {
    error = "";
    isDecoding = true;
    audioFile = file;
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    audioUrl = URL.createObjectURL(file);
    currentTime = 0;
    isPlaying = false;

    try {
      const decoded = await decodeFileToMono16k(file, 260);
      decodedPcm = decoded.pcm;
      decodedPeaks = decoded.peaks;
      audioDurationSec = decoded.durationSec;
      stageCanvas?.requestDraw();
    } catch (e: any) {
      error = `Could not decode audio: ${e?.message || e}`;
      decodedPcm = null;
      decodedPeaks = new Float32Array(0);
    } finally {
      isDecoding = false;
    }
  }

  function onFileInput(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    if (f) handleFile(f);
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    isDragOver = false;
    const f = e.dataTransfer?.files?.[0];
    if (f) handleFile(f);
  }

  async function transcribeCurrentFile() {
    if (!decodedPcm || isTranscribing) return;
    error = "";
    if (!isModelReady) {
      const ok = await loadSelectedModel();
      if (!ok) return;
    }
    isTranscribing = true;
    try {
      const result = await runInferenceOnPcm(decodedPcm, true);
      const run: AsrRun = {
        ...result,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        modelId: selectedSpec.id,
        modelName: selectedSpec.name,
        engineLabel: selectedSpec.engineLabel,
        sourceLabel: audioFile?.name ?? "Recorded clip",
        createdAt: new Date(),
      };
      runs = [run, ...runs];
      activeRunId = run.id;
      stageCanvas?.requestDraw();
    } catch (e: any) {
      error = e?.message || "Transcription failed";
    } finally {
      isTranscribing = false;
    }
  }

  function seekTo(sec: number) {
    if (!audioEl || !Number.isFinite(sec)) return;
    audioEl.currentTime = Math.max(0, Math.min(audioDurationSec, sec));
    currentTime = audioEl.currentTime;
    audioEl.play().catch(() => {});
    stageCanvas?.requestDraw();
  }

  // ---- Live Mic mode (Simon's expanding pause-chunked buffer + MoonshineJS native stream) ----

  async function startMic() {
    if (isRecording) return;
    error = "";

    // In Live mode load the model upfront; in Record mode you can start talking immediately and transcribe on Stop!
    if (micMode === "live" && !isModelReady) {
      const ok = await loadSelectedModel();
      if (!ok) return;
    }

    // MoonshineJS offers its own native streaming MicrophoneTranscriber (Live mode only)
    if (micMode === "live" && selectedSpec.engine === "moonshine-js") {
      try {
        const Moonshine = await import("@moonshine-ai/moonshine-js");
        tentativeText = "";
        isRecording = true;
        micStateLabel = "listening";
        let speechStartedAt = performance.now();

        moonshineMic = new Moonshine.MicrophoneTranscriber(
          selectedSpec.repoOrKey,
          {
            onTranscriptionUpdated(text: string) {
              tentativeText = text.trim();
              micStateLabel = "speaking";
              stageCanvas?.requestDraw();
            },
            onTranscriptionCommitted(text: string) {
              const cleaned = text.trim();
              if (cleaned) {
                const dur = Math.max(0.5, (performance.now() - speechStartedAt) / 1000);
                committedSegments = [
                  ...committedSegments,
                  {
                    id: segSeq++,
                    text: cleaned,
                    durationSec: dur,
                    inferenceMs: moonshineModel?.getLatency?.() ?? 0,
                    at: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
                  },
                ];
              }
              tentativeText = "";
              speechStartedAt = performance.now();
              micStateLabel = "listening";
              stageCanvas?.requestDraw();
            },
            onFrame(_probs: any, frame: Float32Array) {
              if (frame?.length) {
                let sum = 0;
                for (let i = 0; i < frame.length; i++) sum += frame[i] * frame[i];
                const rms = Math.sqrt(sum / frame.length);
                micRmsHistory = [...micRmsHistory.slice(1), Math.min(1, rms * 5)];
                stageCanvas?.requestDraw();
              }
            },
            onError(err: any) {
              error = err?.message || String(err);
            },
          },
          false, // streaming mode
        );
        await moonshineMic.start();
        return;
      } catch (e: any) {
        error = e?.message || "Could not start MoonshineJS mic";
        isRecording = false;
        micStateLabel = "idle";
        return;
      }
    }

    // AudioWorklet capture — used for both Record (full-context non-streaming) and Live (model-tuned pause-chunking)
    try {
      micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      micCtx = new AudioContext();
      micWorkletUrl = createMicWorkletUrl();
      await micCtx.audioWorklet.addModule(micWorkletUrl);

      const source = micCtx.createMediaStreamSource(micStream);
      const node = new AudioWorkletNode(micCtx, "pcm-capture-processor");

      micChunks = [];
      micAllChunks = [];
      micSampleCount = 0;
      hasSpeechInUtterance = false;
      lastSpeechAt = 0;
      lastReprocessAt = 0;
      micInFlight = false;
      tentativeText = "";
      utteranceSeconds = 0;
      recordingSeconds = 0;
      isRecording = true;
      micStateLabel = micMode === "record" ? "recording" : "listening";

      const srcRate = micCtx.sampleRate;
      const chunkCfg = selectedSpec.chunking;
      let totalRecordedSamples = 0;

      node.port.onmessage = (ev: MessageEvent<{ samples: Float32Array; rms: number }>) => {
        const { samples, rms } = ev.data;
        const pcm16 = resampleMono(samples, srcRate, TARGET_SAMPLE_RATE);

        micRmsHistory = [...micRmsHistory.slice(1), Math.min(1, rms * 6)];

        if (micMode === "record") {
          micAllChunks.push(pcm16);
          totalRecordedSamples += pcm16.length;
          recordingSeconds = totalRecordedSamples / TARGET_SAMPLE_RATE;
          micStateLabel = "recording";
          stageCanvas?.requestDraw();
          return;
        }

        const nowMs = performance.now();
        if (rms >= speechThreshold) {
          hasSpeechInUtterance = true;
          lastSpeechAt = nowMs;
          micStateLabel = micInFlight ? "transcribing" : "speaking";
        } else if (!micInFlight) {
          micStateLabel = "listening";
        }

        if (hasSpeechInUtterance) {
          micChunks.push(pcm16);
          micAllChunks.push(pcm16);
          micSampleCount += pcm16.length;
          utteranceSeconds = micSampleCount / TARGET_SAMPLE_RATE;
        }
        stageCanvas?.requestDraw();
      };

      source.connect(node);

      if (micMode === "live") {
        // Model-tuned pause & expanding-buffer loop (respects minChunkSec / maxChunkSec per model family)
        micTimer = setInterval(async () => {
          if (!isRecording || !hasSpeechInUtterance || micInFlight) return;
          const nowMs = performance.now();
          const silenceMs = nowMs - lastSpeechAt;
          const sinceLastRunMs = nowMs - lastReprocessAt;
          const durSec = micSampleCount / TARGET_SAMPLE_RATE;

          const hitCap = durSec >= chunkCfg.maxChunkSec;
          const longPause = silenceMs >= chunkCfg.longPauseMs && durSec >= chunkCfg.minChunkSec;
          const shortPause =
            silenceMs >= chunkCfg.shortPauseMs &&
            sinceLastRunMs >= Math.max(500, chunkCfg.shortPauseMs) &&
            durSec >= chunkCfg.minChunkSec;
          const periodicUpdate = sinceLastRunMs >= chunkCfg.periodicMs && durSec >= Math.max(1.5, chunkCfg.minChunkSec);

          if (!hitCap && !longPause && !shortPause && !periodicUpdate) return;

          const shouldCommit = hitCap || longPause;
          const snapshot = concatFloat32(micChunks);
          if (shouldCommit) {
            micChunks = [];
            micSampleCount = 0;
            hasSpeechInUtterance = false;
            utteranceSeconds = 0;
          }

          micInFlight = true;
          micStateLabel = "transcribing";
          lastReprocessAt = performance.now();
          stageCanvas?.requestDraw();

          try {
            const res = await runInferenceOnPcm(snapshot, false);
            if (shouldCommit) {
              if (res.text) {
                committedSegments = [
                  ...committedSegments,
                  {
                    id: segSeq++,
                    text: res.text,
                    durationSec: res.audioDurationSec,
                    inferenceMs: res.inferenceMs,
                    at: new Date().toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                    }),
                  },
                ];
              }
              tentativeText = "";
            } else if (isRecording) {
              tentativeText = res.text;
            }
          } catch (e: any) {
            error = e?.message || "Live transcription error";
          } finally {
            micInFlight = false;
            micStateLabel = isRecording ? "listening" : "idle";
            stageCanvas?.requestDraw();
          }
        }, 200);
      }
    } catch (e: any) {
      error = e?.message || "Microphone permission denied or unavailable";
      stopMic();
    }
  }

  async function stopMic() {
    const wasRecordMode = micMode === "record";
    if (moonshineMic) {
      try {
        moonshineMic.stop();
      } catch {}
      moonshineMic = null;
    }
    clearInterval(micTimer);
    micTimer = undefined;

    const remaining = micChunks.length > 0 && hasSpeechInUtterance ? concatFloat32(micChunks) : null;
    const fullClip = micAllChunks.length > 0 ? concatFloat32(micAllChunks) : null;

    micChunks = [];
    micAllChunks = [];
    micSampleCount = 0;
    hasSpeechInUtterance = false;
    utteranceSeconds = 0;
    recordingSeconds = 0;

    micStream?.getTracks().forEach((t) => t.stop());
    micStream = null;
    await micCtx?.close().catch(() => {});
    micCtx = null;
    if (micWorkletUrl) {
      URL.revokeObjectURL(micWorkletUrl);
      micWorkletUrl = null;
    }

    isRecording = false;
    micStateLabel = "idle";
    stageCanvas?.requestDraw();

    // Save recorded clip to memory so user can replay or compare across other models
    if (fullClip && fullClip.length > 4800) {
      decodedPcm = fullClip;
      decodedPeaks = computePeaks(fullClip, 260);
      audioDurationSec = fullClip.length / TARGET_SAMPLE_RATE;
      const wavBlob = encodeWav(fullClip, TARGET_SAMPLE_RATE);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      audioUrl = URL.createObjectURL(wavBlob);
      audioFile = new File([wavBlob], `recording-${new Date().toISOString().slice(11, 19).replace(/:/g, "")}.wav`, {
        type: "audio/wav",
      });

      // Record (non-streaming) mode: immediately run ONE full-context pass with word timestamps!
      if (wasRecordMode) {
        await transcribeCurrentFile();
        return;
      }
    }

    // Live mode: flush final utterance if above minimum chunk floor
    const minSamples = Math.round(selectedSpec.chunking.minChunkSec * TARGET_SAMPLE_RATE);
    if (remaining && remaining.length >= Math.min(minSamples, 8000) && selectedSpec.engine !== "moonshine-js") {
      try {
        const res = await runInferenceOnPcm(remaining, false);
        if (res.text) {
          committedSegments = [
            ...committedSegments,
            {
              id: segSeq++,
              text: res.text,
              durationSec: res.audioDurationSec,
              inferenceMs: res.inferenceMs,
              at: new Date().toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
              }),
            },
          ];
        }
        tentativeText = "";
      } catch {}
    }
  }

  // ---- DrawableCanvas stage renderer ----

  function drawStage(ctx: CanvasRenderingContext2D, info: CanvasDrawInfo) {
    const { width, height, drawElement } = info;

    // Subtle dark slate stage background
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, "#0f172a");
    bg.addColorStop(1, "#1e293b");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Subtle center baseline
    const midY = height * 0.56;
    ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(16, midY);
    ctx.lineTo(width - 16, midY);
    ctx.stroke();

    if (mode === "mic") {
      const bars = micRmsHistory.length;
      const padX = 20;
      const usableW = Math.max(10, width - padX * 2);
      const barStep = usableW / bars;
      const barW = Math.max(2, barStep - 2);
      const maxAmp = height * 0.34;

      // Silence threshold dashed line
      const threshH = Math.min(1, speechThreshold * 6) * maxAmp;
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = "rgba(251, 191, 36, 0.35)";
      ctx.beginPath();
      ctx.moveTo(padX, midY - threshH);
      ctx.lineTo(width - padX, midY - threshH);
      ctx.stroke();
      ctx.restore();

      for (let i = 0; i < bars; i++) {
        const val = micRmsHistory[i];
        const barH = Math.max(3, val * maxAmp);
        const x = padX + i * barStep;
        const above = val >= Math.min(1, speechThreshold * 6);
        ctx.fillStyle = isRecording
          ? above
            ? "#34d399"
            : "rgba(148, 163, 184, 0.35)"
          : "rgba(100, 116, 139, 0.25)";
        ctx.beginPath();
        ctx.roundRect(x, midY - barH, barW, barH * 2, 2);
        ctx.fill();
      }
    } else {
      // File waveform + playhead scrubber
      const padX = 20;
      const usableW = Math.max(10, width - padX * 2);
      const maxAmp = height * 0.35;

      if (decodedPeaks.length > 0) {
        const progress = audioDurationSec > 0 ? currentTime / audioDurationSec : 0;
        const playX = padX + progress * usableW;
        const step = usableW / decodedPeaks.length;
        const barW = Math.max(1.5, step - 1);

        for (let i = 0; i < decodedPeaks.length; i++) {
          const x = padX + i * step;
          const h = Math.max(2, decodedPeaks[i] * maxAmp);
          ctx.fillStyle = x <= playX ? "#f59e0b" : "rgba(148, 163, 184, 0.42)";
          ctx.beginPath();
          ctx.roundRect(x, midY - h, barW, h * 2, 1.5);
          ctx.fill();
        }

        // Playhead line
        ctx.strokeStyle = "#fbbf24";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(playX, 16);
        ctx.lineTo(playX, height - 12);
        ctx.stroke();
      } else {
        ctx.fillStyle = "rgba(148, 163, 184, 0.45)";
        ctx.font = "13px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("Drop audio or video below to visualize and transcribe", width / 2, midY - 6, width - 32);
      }
    }

    // Paint real, selectable HTML badges onto the canvas (native HTML-in-Canvas on Chrome 157+, DOM overlay fallback elsewhere)
    if (stageBadgeEl) {
      drawElement(stageBadgeEl, 14, 10);
    }
    if (tentativePillEl && mode === "mic" && tentativeText.trim()) {
      const pillW = tentativePillEl.offsetWidth || 260;
      const pillH = tentativePillEl.offsetHeight || 28;
      drawElement(tentativePillEl, Math.max(14, (width - pillW) / 2), height - pillH - 10);
    }
  }

  function handleCanvasPointerDown(e: PointerEvent) {
    if (mode !== "file" || audioDurationSec <= 0) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const padX = 20;
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left - padX) / Math.max(1, rect.width - padX * 2)));
    seekTo(frac * audioDurationSec);
  }

  $effect(() => {
    void mode;
    void micMode;
    void selectedModelId;
    void isRecording;
    void isTranscribing;
    void micStateLabel;
    void tentativeText;
    void currentTime;
    void decodedPeaks;
    void activeRunId;
    stageCanvas?.requestDraw();
  });

  function copyText(text: string, id: string) {
    navigator.clipboard.writeText(text);
    copiedId = id;
    setTimeout(() => {
      if (copiedId === id) copiedId = null;
    }, 1500);
  }
</script>

<div class="max-w-5xl mx-auto px-4 sm:px-6 py-5 space-y-5">
  <!-- Header -->
  <div class="flex flex-wrap items-baseline justify-between gap-3 border-b border-gray-200 pb-4">
    <div>
      <h1 class="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight">Browser Transcribe</h1>
      <p class="text-sm text-gray-500 mt-1">
        Local speech-to-text running entirely in your browser — compare small open-source models across 3 engines. Audio never leaves your device.
      </p>
    </div>
    <div class="flex items-center gap-2 text-xs text-gray-500 font-mono">
      <span class="px-2 py-0.5 rounded bg-gray-100 text-gray-600">
        {hasWebgpu ? "WebGPU ready" : "WASM only"}
      </span>
      <span
        class="px-2 py-0.5 rounded {htmlInCanvasSupported ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'}"
        title={htmlInCanvasSupported ? "Using native Chrome 157+ HTML-in-Canvas" : "Using standard canvas + DOM overlay fallback"}
      >
        {htmlInCanvasSupported ? "HTML-in-Canvas" : "Canvas fallback"}
      </span>
    </div>
  </div>

  <!-- Engine & Model Bar -->
  <div class="bg-gray-50 border border-gray-200 rounded-lg p-3.5 space-y-3">
    <div class="flex flex-wrap items-center gap-3">
      <!-- Model Picker -->
      <div class="flex-1 min-w-[240px]">
        <label for="asr-model-select" class="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
          Engine &amp; Model
        </label>
        <Select.Root
          type="single"
          value={selectedModelId}
          onValueChange={(v) => {
            if (v && v !== selectedModelId) {
              if (isRecording) stopMic();
              selectedModelId = v;
              checkCacheStatus(v);
            }
          }}
        >
          <Select.Trigger
            id="asr-model-select"
            class="w-full flex items-center justify-between gap-2 px-3 py-2 bg-white border border-gray-300 rounded-md text-sm text-left hover:border-gray-400 transition-colors"
          >
            <span class="truncate">
              <span class="text-xs font-mono text-indigo-600 mr-1.5">{selectedSpec.engineLabel}</span>
              <span class="font-medium text-gray-900">{selectedSpec.name}</span>
              <span class="text-xs text-gray-400 ml-1.5">{selectedSpec.sizeLabel}</span>
            </span>
            <span class="text-gray-400 text-xs shrink-0">▾</span>
          </Select.Trigger>
          <Select.Portal>
            <Select.Content
              class="z-50 w-[min(440px,92vw)] max-h-[360px] overflow-y-auto bg-white border border-gray-200 rounded-lg shadow-xl p-1.5 space-y-0.5"
              sideOffset={4}
            >
              <Select.Viewport>
                {#each ASR_MODELS as m (m.id)}
                  <Select.Item
                    value={m.id}
                    label={`${m.engineLabel} — ${m.name}`}
                    class="px-2.5 py-2 rounded-md cursor-pointer data-[highlighted]:bg-gray-100"
                  >
                    {#snippet children({ selected })}
                      <div class="flex items-baseline justify-between gap-2">
                        <div class="text-sm">
                          <span class="text-[11px] font-mono text-indigo-600 mr-1.5">{m.engineLabel}</span>
                          <span class="font-medium text-gray-900">{m.name}</span>
                          {#if selected}<span class="text-emerald-600 ml-1.5 text-xs">✓</span>{/if}
                        </div>
                        <span class="text-xs font-mono text-gray-400 shrink-0">{m.sizeLabel}</span>
                      </div>
                      <div class="flex flex-wrap items-center gap-1.5 mt-1 text-[11px] text-gray-500">
                        <span>{m.languages}</span>
                        <span>·</span>
                        <span>{m.timestamps ? "word timestamps" : "text only"}</span>
                        {#if m.streamingNative}
                          <span>·</span>
                          <span class="text-emerald-700">native stream</span>
                        {/if}
                      </div>
                    {/snippet}
                  </Select.Item>
                {/each}
              </Select.Viewport>
            </Select.Content>
          </Select.Portal>
        </Select.Root>
      </div>

      <!-- Backend toggle -->
      {#if selectedSpec.engine !== "moonshine-js"}
        <div>
          <span class="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">Backend</span>
          <ToggleGroup.Root
            type="single"
            value={preferWebgpu && hasWebgpu ? "webgpu" : "wasm"}
            onValueChange={(v) => {
              if (!v) return;
              preferWebgpu = v === "webgpu";
              if (loadedModelId === selectedModelId) loadedModelId = null;
            }}
            class="inline-flex border border-gray-300 rounded-md overflow-hidden bg-white"
          >
            <ToggleGroup.Item
              value="webgpu"
              disabled={!hasWebgpu}
              class="px-2.5 py-2 text-xs font-mono transition-colors data-[state=on]:bg-gray-900 data-[state=on]:text-white disabled:opacity-40"
            >WebGPU</ToggleGroup.Item>
            <ToggleGroup.Item
              value="wasm"
              class="px-2.5 py-2 text-xs font-mono transition-colors data-[state=on]:bg-gray-900 data-[state=on]:text-white"
            >WASM</ToggleGroup.Item>
          </ToggleGroup.Root>
        </div>
      {/if}

      <!-- Language (Whisper models only) -->
      {#if selectedSpec.isWhisper}
        <div>
          <label for="asr-lang" class="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">Language</label>
          <select
            id="asr-lang"
            bind:value={language}
            class="px-2.5 py-2 bg-white border border-gray-300 rounded-md text-xs font-mono"
          >
            <option value="auto">Auto</option>
            <option value="english">English</option>
            <option value="urdu">Urdu</option>
            <option value="hindi">Hindi</option>
            <option value="arabic">Arabic</option>
            <option value="french">French</option>
            <option value="german">German</option>
            <option value="spanish">Spanish</option>
            <option value="japanese">Japanese</option>
            <option value="chinese">Chinese</option>
          </select>
        </div>
      {/if}

      <!-- Load / Ready action -->
      <div class="self-end flex items-center gap-2">
        <button
          type="button"
          onclick={loadSelectedModel}
          disabled={isLoadingModel || isModelReady}
          class="px-3.5 py-2 rounded-md text-sm font-medium transition-colors
            {isModelReady
              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
              : 'bg-gray-900 text-white hover:bg-gray-800 disabled:opacity-50'}"
        >
          {#if isLoadingModel}
            Loading…
          {:else if isModelReady}
            ✓ Ready ({loadedBackend})
          {:else}
            Load {selectedSpec.sizeLabel}
          {/if}
        </button>

        {#if modelCached}
          <button
            type="button"
            onclick={clearSelectedCache}
            class="px-2 py-2 text-xs text-gray-400 hover:text-red-600 transition-colors"
            title="Clear cached model weights from browser storage"
          >clear cache</button>
        {/if}
      </div>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
      <span>{selectedSpec.notes}</span>
      {#if modelCached === true}
        <span class="font-mono text-emerald-700">cached locally</span>
      {:else if modelCached === false}
        <span class="font-mono text-gray-400">downloads on first load</span>
      {/if}
    </div>

    {#if isLoadingModel && loadProgress}
      <div class="space-y-1 pt-1">
        <div class="flex justify-between text-[11px] font-mono text-gray-500">
          <span class="truncate max-w-[70%]">{loadProgress.file}</span>
          <span>
            {#if loadProgress.total > 0}
              {(loadProgress.loaded / 1_048_576).toFixed(1)} / {(loadProgress.total / 1_048_576).toFixed(1)} MB ({Math.round(loadProgress.percent)}%)
            {:else}
              {loadProgress.status}…
            {/if}
          </span>
        </div>
        <div class="h-1.5 w-full bg-gray-200 rounded-full overflow-hidden">
          <div
            class="h-full bg-indigo-600 transition-all duration-150"
            style="width: {Math.max(4, Math.min(100, loadProgress.percent))}%"
          ></div>
        </div>
      </div>
    {/if}
  </div>

  {#if error}
    <div class="p-3 rounded-md bg-red-50 border border-red-200 text-sm text-red-700 flex items-start justify-between gap-3">
      <span>{error}</span>
      <button type="button" onclick={() => (error = "")} class="text-xs text-red-500 hover:text-red-700">dismiss</button>
    </div>
  {/if}

  <!-- Mode Switch + Primary Controls -->
  <div class="flex flex-wrap items-center justify-between gap-3">
    <ToggleGroup.Root
      type="single"
      value={mode}
      onValueChange={(v) => {
        if (v === "mic" || v === "file") {
          if (isRecording && v !== "mic") stopMic();
          mode = v;
        }
      }}
      class="inline-flex border border-gray-300 rounded-md overflow-hidden bg-white"
    >
      <ToggleGroup.Item
        value="mic"
        class="px-3.5 py-1.5 text-sm font-medium transition-colors data-[state=on]:bg-gray-900 data-[state=on]:text-white text-gray-600"
      >Live Mic</ToggleGroup.Item>
      <ToggleGroup.Item
        value="file"
        class="px-3.5 py-1.5 text-sm font-medium transition-colors data-[state=on]:bg-gray-900 data-[state=on]:text-white text-gray-600"
      >Audio / Video File</ToggleGroup.Item>
    </ToggleGroup.Root>

    {#if mode === "mic"}
      <div class="flex flex-wrap items-center gap-3">
        <!-- Streaming (Live) vs Non-streaming (Record full context) toggle -->
        <ToggleGroup.Root
          type="single"
          value={micMode}
          onValueChange={(v) => {
            if ((v === "live" || v === "record") && !isRecording) micMode = v;
          }}
          class="inline-flex border border-gray-300 rounded-md overflow-hidden bg-white text-xs"
        >
          <ToggleGroup.Item
            value="live"
            disabled={isRecording}
            title="Live pause-chunked revisions as you speak"
            class="px-2.5 py-1.5 font-medium transition-colors data-[state=on]:bg-indigo-600 data-[state=on]:text-white text-gray-600 disabled:opacity-50"
          >Live (streaming)</ToggleGroup.Item>
          <ToggleGroup.Item
            value="record"
            disabled={isRecording}
            title="Record uninterrupted, then run one full-context pass with word timestamps"
            class="px-2.5 py-1.5 font-medium transition-colors data-[state=on]:bg-indigo-600 data-[state=on]:text-white text-gray-600 disabled:opacity-50"
          >Record (full context)</ToggleGroup.Item>
        </ToggleGroup.Root>

        {#if micMode === "live" && selectedSpec.engine !== "moonshine-js"}
          <label class="flex items-center gap-2 text-xs text-gray-500">
            <span>Sensitivity</span>
            <input
              type="range"
              min="0.005"
              max="0.06"
              step="0.002"
              bind:value={speechThreshold}
              class="w-20 accent-amber-500"
            />
          </label>
        {/if}

        <button
          type="button"
          onclick={() => (isRecording ? stopMic() : startMic())}
          disabled={isLoadingModel || isTranscribing}
          class="px-4 py-2 rounded-md text-sm font-semibold transition-colors
            {isRecording
              ? 'bg-red-600 text-white hover:bg-red-700'
              : micMode === 'record'
                ? 'bg-amber-500 text-gray-950 hover:bg-amber-400 disabled:opacity-50'
                : 'bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50'}"
        >
          {#if isTranscribing}
            Transcribing…
          {:else if isRecording}
            {micMode === "record" ? "■ Stop & Transcribe" : "■ Stop Dictation"}
          {:else}
            {micMode === "record" ? "● Record Clip" : "● Start Live Mic"}
          {/if}
        </button>
      </div>
    {:else if decodedPcm}
      <button
        type="button"
        onclick={transcribeCurrentFile}
        disabled={isTranscribing || isLoadingModel}
        class="px-4 py-2 rounded-md text-sm font-semibold bg-amber-500 text-gray-950 hover:bg-amber-400 disabled:opacity-50 transition-colors"
      >
        {#if isTranscribing}
          Transcribing…
        {:else if isModelReady}
          Transcribe with {selectedSpec.name}
        {:else}
          Load &amp; Transcribe ({selectedSpec.sizeLabel})
        {/if}
      </button>
    {/if}
  </div>

  <!-- Interactive DrawableCanvas Stage -->
  <DrawableCanvas
    bind:this={stageCanvas}
    bind:supported={htmlInCanvasSupported}
    onDraw={drawStage}
    onpointerdown={handleCanvasPointerDown}
    ariaLabel="Audio waveform and live transcription status"
    class="rounded-lg border border-gray-800 select-none {mode === 'file' && decodedPcm ? 'cursor-pointer' : ''}"
    style="height: 170px;"
  >
    {#snippet drawables()}
      <!-- Real HTML badge painted via drawElementImage in Chrome 157+, DOM overlay fallback elsewhere -->
      <div
        bind:this={stageBadgeEl}
        drawable
        class="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-slate-950/85 border border-slate-700/80 text-xs font-mono text-slate-200 backdrop-blur-xs"
      >
        {#if mode === "mic"}
          <span
            class="w-2 h-2 rounded-full {isRecording
              ? micStateLabel === 'recording'
                ? 'bg-red-500 animate-pulse'
                : micStateLabel === 'speaking'
                  ? 'bg-emerald-400'
                  : micStateLabel === 'transcribing'
                    ? 'bg-amber-400'
                    : 'bg-red-500'
              : isTranscribing
                ? 'bg-amber-400 animate-pulse'
                : 'bg-slate-500'}"
          ></span>
          <span>
            {#if isTranscribing}
              transcribing full recording…
            {:else if isRecording}
              {micMode === "record"
                ? `recording · ${formatClock(recordingSeconds)} (full context on stop)`
                : micStateLabel === "speaking"
                  ? `speaking · ${utteranceSeconds.toFixed(1)}s / ${selectedSpec.chunking.maxChunkSec}s`
                  : micStateLabel === "transcribing"
                    ? "transcribing pause…"
                    : "listening…"}
            {:else}
              {micMode === "record"
                ? "record mode · full context + timestamps"
                : `live mode · ${selectedSpec.chunking.minChunkSec}s–${selectedSpec.chunking.maxChunkSec}s window`}
            {/if}
          </span>
        {:else if audioFile}
          <span class="text-amber-300 font-semibold truncate max-w-[220px]">{audioFile.name}</span>
          <span class="text-slate-400">{formatClock(currentTime)} / {formatClock(audioDurationSec)}</span>
          {#if activeRun}
            <span class="text-emerald-400">{activeRun.rtf.toFixed(2)}× RTF</span>
          {/if}
        {:else}
          <span class="text-slate-400">no audio loaded</span>
        {/if}
      </div>

      {#if mode === "mic" && tentativeText.trim()}
        <div
          bind:this={tentativePillEl}
          drawable
          class="max-w-[90%] px-3 py-1 rounded-full bg-amber-500/90 text-slate-950 text-xs font-medium truncate shadow"
        >
          {tentativeText}
        </div>
      {/if}
    {/snippet}
  </DrawableCanvas>

  <!-- Mode Body -->
  {#if mode === "mic" && micMode === "live"}
    <div class="border border-gray-200 rounded-lg bg-white p-4 space-y-3">
      <div class="flex items-center justify-between gap-2">
        <h2 class="text-xs font-semibold uppercase tracking-wide text-gray-500">
          Live Transcript
          {#if selectedSpec.engine !== "moonshine-js"}
            <span class="font-normal normal-case text-gray-400 ml-1">
              ({selectedSpec.chunking.minChunkSec}s min · {selectedSpec.chunking.shortPauseMs}ms pause · commits at {selectedSpec.chunking.longPauseMs}ms or {selectedSpec.chunking.maxChunkSec}s)
            </span>
          {/if}
        </h2>
        <div class="flex items-center gap-2 text-xs">
          {#if combinedMicText}
            <button
              type="button"
              onclick={() => copyText(combinedMicText, "mic")}
              class="px-2 py-1 rounded border border-gray-200 text-gray-600 hover:bg-gray-50"
            >{copiedId === "mic" ? "✓ copied" : "copy"}</button>
            <button
              type="button"
              onclick={() => downloadText("dictation.txt", combinedMicText)}
              class="px-2 py-1 rounded border border-gray-200 text-gray-600 hover:bg-gray-50"
            >.txt</button>
            <button
              type="button"
              onclick={() => {
                committedSegments = [];
                tentativeText = "";
              }}
              class="px-2 py-1 rounded text-gray-400 hover:text-red-600"
            >clear</button>
          {/if}
        </div>
      </div>

      {#if committedSegments.length === 0 && !tentativeText}
        <p class="text-sm text-gray-400 py-8 text-center">
          Hit <strong>Start Live Mic</strong> and talk. Pause briefly to see live revisions, or pause longer to commit a line.
        </p>
      {:else}
        <div class="space-y-2 max-h-[360px] overflow-y-auto pr-1">
          {#each committedSegments as seg (seg.id)}
            <div class="flex items-baseline gap-3 text-sm leading-relaxed">
              <span class="text-[11px] font-mono text-gray-400 shrink-0">{seg.at}</span>
              <p class="text-gray-800 flex-1">{seg.text}</p>
              {#if seg.inferenceMs > 0}
                <span class="text-[11px] font-mono text-gray-300 shrink-0">{Math.round(seg.inferenceMs)}ms</span>
              {/if}
            </div>
          {/each}

          {#if tentativeText}
            <div class="flex items-baseline gap-3 text-sm leading-relaxed">
              <span class="text-[11px] font-mono text-amber-500 shrink-0">live</span>
              <p class="text-gray-500 italic flex-1">{tentativeText}</p>
            </div>
          {/if}
        </div>
      {/if}

      {#if !isRecording && decodedPcm && audioFile}
        <div class="pt-3 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
          <span>Recorded {formatClock(audioDurationSec)} saved in memory — switch to <strong>Audio / Video File</strong> mode to replay or test another model on this exact clip.</span>
          <button
            type="button"
            onclick={() => (mode = "file")}
            class="px-2.5 py-1 rounded bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium"
          >Compare models on this clip →</button>
        </div>
      {/if}
    </div>
  {:else if mode === "mic" && micMode === "record"}
    <!-- Non-streaming Record mode: clean recording, then full-context transcript + audio player + model comparison -->
    <div class="space-y-3">
      {#if !activeRun && !audioUrl}
        <div class="border border-gray-200 rounded-lg bg-white p-6 text-center text-sm text-gray-400">
          Hit <strong>Record Clip</strong> and talk without interruption. On <strong>Stop &amp; Transcribe</strong>, the full recording runs in one pass for maximum accuracy{selectedSpec.timestamps ? " + clickable word timestamps" : ""}.
        </div>
      {/if}

      {#if audioUrl}
        <div class="flex flex-wrap items-center gap-3">
          <audio
            bind:this={audioEl}
            src={audioUrl}
            controls
            class="flex-1 min-w-[240px] h-10"
            ontimeupdate={() => {
              if (audioEl) {
                currentTime = audioEl.currentTime;
                stageCanvas?.requestDraw();
              }
            }}
            onplay={() => (isPlaying = true)}
            onpause={() => (isPlaying = false)}
          ></audio>
          {#if decodedPcm && !isRecording}
            <button
              type="button"
              onclick={transcribeCurrentFile}
              disabled={isTranscribing || isLoadingModel}
              class="px-3.5 py-2 rounded-md text-xs font-semibold bg-gray-900 text-white hover:bg-gray-800 disabled:opacity-50"
            >
              {isTranscribing ? "Transcribing…" : `Re-run with ${selectedSpec.name}`}
            </button>
          {/if}
        </div>
      {/if}

      {#if activeRun}
        <div class="border border-gray-200 rounded-lg bg-white p-4 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-2.5">
            <div class="flex flex-wrap items-center gap-2 text-xs">
              <span class="font-mono px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">{activeRun.engineLabel}</span>
              <span class="font-semibold text-gray-900">{activeRun.modelName}</span>
              <span class="text-gray-400">·</span>
              <span class="font-mono text-gray-500">
                {(activeRun.inferenceMs / 1000).toFixed(2)}s for {formatClock(activeRun.audioDurationSec)} ({activeRun.rtf.toFixed(2)}× RTF)
              </span>
              <span class="font-mono text-gray-400">· {activeRun.backend}</span>
            </div>

            <div class="flex items-center gap-1.5 text-xs">
              <button
                type="button"
                onclick={() => copyText(activeRun.text, activeRun.id)}
                class="px-2 py-1 rounded border border-gray-200 text-gray-600 hover:bg-gray-50"
              >{copiedId === activeRun.id ? "✓ copied" : "copy"}</button>
              <button
                type="button"
                onclick={() => downloadText(`${activeRun.sourceLabel}.txt`, activeRun.text)}
                class="px-2 py-1 rounded border border-gray-200 text-gray-600 hover:bg-gray-50"
              >.txt</button>
              <button
                type="button"
                onclick={() => downloadText(`${activeRun.sourceLabel}.srt`, toSrt(activeRun))}
                class="px-2 py-1 rounded border border-gray-200 text-gray-600 hover:bg-gray-50"
              >.srt</button>
              <button
                type="button"
                onclick={() =>
                  downloadText(
                    `${activeRun.sourceLabel}.json`,
                    JSON.stringify(activeRun, null, 2),
                    "application/json",
                  )}
                class="px-2 py-1 rounded border border-gray-200 text-gray-600 hover:bg-gray-50"
              >.json</button>
            </div>
          </div>

          {#if activeRun.words.length > 0}
            <p class="text-[11px] text-gray-400">Click any word to jump playback to that timestamp:</p>
            <div class="leading-7 text-sm text-gray-800 flex flex-wrap gap-x-1 gap-y-0.5">
              {#each activeRun.words as w, idx (idx)}
                {@const active = isPlaying && currentTime >= w.start && currentTime <= (w.end || w.start + 0.4)}
                <button
                  type="button"
                  onclick={() => seekTo(w.start)}
                  title={`${formatTimestamp(w.start)}–${formatTimestamp(w.end)}${w.confidence !== undefined ? ` (${Math.round(w.confidence * 100)}%)` : ""}`}
                  class="px-0.5 rounded transition-colors hover:bg-amber-100 {active ? 'bg-amber-200 text-gray-950 font-medium' : ''}"
                >{w.text}</button>
              {/each}
            </div>
          {:else}
            <p class="text-sm leading-relaxed text-gray-800 whitespace-pre-wrap">{activeRun.text || "(empty transcript)"}</p>
          {/if}
        </div>
      {/if}

      {#if runs.length > 1}
        <div class="border border-gray-200 rounded-lg bg-gray-50/70 p-3.5 space-y-2">
          <h2 class="text-xs font-semibold uppercase tracking-wide text-gray-500">
            Model Comparison ({runs.length} runs)
          </h2>
          <div class="space-y-1.5">
            {#each runs as run (run.id)}
              <button
                type="button"
                onclick={() => (activeRunId = run.id)}
                class="w-full text-left px-3 py-2 rounded-md border text-xs transition-colors flex flex-wrap items-baseline justify-between gap-2
                  {activeRun?.id === run.id
                    ? 'bg-white border-indigo-400 shadow-2xs'
                    : 'bg-white/60 border-gray-200 hover:bg-white'}"
              >
                <div class="flex items-baseline gap-2 min-w-0">
                  <span class="font-mono text-indigo-600 shrink-0">{run.engineLabel}</span>
                  <span class="font-medium text-gray-900 shrink-0">{run.modelName}</span>
                  <span class="text-gray-500 truncate">{run.text.slice(0, 90)}{run.text.length > 90 ? "…" : ""}</span>
                </div>
                <span class="font-mono text-gray-500 shrink-0">
                  {(run.inferenceMs / 1000).toFixed(2)}s · {run.rtf.toFixed(2)}× RTF
                </span>
              </button>
            {/each}
          </div>
        </div>
      {/if}
    </div>
  {:else}
    <!-- File Dropzone & Audio Player -->
    <div class="space-y-3">
      <div
        role="region"
        aria-label="Audio file dropzone"
        ondragover={(e) => {
          e.preventDefault();
          isDragOver = true;
        }}
        ondragleave={() => (isDragOver = false)}
        ondrop={onDrop}
        class="border-2 border-dashed rounded-lg p-5 text-center transition-colors
          {isDragOver ? 'border-amber-500 bg-amber-50/50' : 'border-gray-300 bg-white hover:border-gray-400'}"
      >
        <input
          id="asr-file-input"
          type="file"
          accept="audio/*,video/*"
          onchange={onFileInput}
          class="hidden"
        />
        <label for="asr-file-input" class="cursor-pointer block">
          {#if isDecoding}
            <span class="text-sm text-gray-500 animate-pulse">Decoding audio to 16 kHz mono…</span>
          {:else if audioFile}
            <span class="text-sm text-gray-700 font-medium">{audioFile.name}</span>
            <span class="text-xs text-gray-400 ml-2">({formatClock(audioDurationSec)} · click or drop to replace)</span>
          {:else}
            <span class="text-sm text-gray-700 font-medium">Drop an audio or video file here</span>
            <span class="text-xs text-gray-400 block mt-0.5">or click to browse (mp3, wav, m4a, ogg, webm, mp4)</span>
          {/if}
        </label>
      </div>

      {#if audioUrl}
        <audio
          bind:this={audioEl}
          src={audioUrl}
          controls
          class="w-full h-10"
          ontimeupdate={() => {
            if (audioEl) {
              currentTime = audioEl.currentTime;
              stageCanvas?.requestDraw();
            }
          }}
          onplay={() => (isPlaying = true)}
          onpause={() => (isPlaying = false)}
        ></audio>
      {/if}
    </div>

    <!-- Active Run Transcript -->
    {#if activeRun}
      <div class="border border-gray-200 rounded-lg bg-white p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-2.5">
          <div class="flex flex-wrap items-center gap-2 text-xs">
            <span class="font-mono px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">{activeRun.engineLabel}</span>
            <span class="font-semibold text-gray-900">{activeRun.modelName}</span>
            <span class="text-gray-400">·</span>
            <span class="font-mono text-gray-500">
              {(activeRun.inferenceMs / 1000).toFixed(2)}s for {formatClock(activeRun.audioDurationSec)} ({activeRun.rtf.toFixed(2)}× RTF)
            </span>
            <span class="font-mono text-gray-400">· {activeRun.backend}</span>
          </div>

          <div class="flex items-center gap-1.5 text-xs">
            <button
              type="button"
              onclick={() => copyText(activeRun.text, activeRun.id)}
              class="px-2 py-1 rounded border border-gray-200 text-gray-600 hover:bg-gray-50"
            >{copiedId === activeRun.id ? "✓ copied" : "copy"}</button>
            <button
              type="button"
              onclick={() => downloadText(`${activeRun.sourceLabel}.txt`, activeRun.text)}
              class="px-2 py-1 rounded border border-gray-200 text-gray-600 hover:bg-gray-50"
            >.txt</button>
            <button
              type="button"
              onclick={() => downloadText(`${activeRun.sourceLabel}.srt`, toSrt(activeRun))}
              class="px-2 py-1 rounded border border-gray-200 text-gray-600 hover:bg-gray-50"
            >.srt</button>
            <button
              type="button"
              onclick={() =>
                downloadText(
                  `${activeRun.sourceLabel}.json`,
                  JSON.stringify(activeRun, null, 2),
                  "application/json",
                )}
              class="px-2 py-1 rounded border border-gray-200 text-gray-600 hover:bg-gray-50"
            >.json</button>
          </div>
        </div>

        {#if activeRun.words.length > 0}
          <p class="text-[11px] text-gray-400">Click any word to jump audio playback to that timestamp:</p>
          <div class="leading-7 text-sm text-gray-800 flex flex-wrap gap-x-1 gap-y-0.5">
            {#each activeRun.words as w, idx (idx)}
              {@const active = isPlaying && currentTime >= w.start && currentTime <= (w.end || w.start + 0.4)}
              <button
                type="button"
                onclick={() => seekTo(w.start)}
                title={`${formatTimestamp(w.start)}–${formatTimestamp(w.end)}${w.confidence !== undefined ? ` (${Math.round(w.confidence * 100)}%)` : ""}`}
                class="px-0.5 rounded transition-colors hover:bg-amber-100 {active ? 'bg-amber-200 text-gray-950 font-medium' : ''}"
              >{w.text}</button>
            {/each}
          </div>
        {:else}
          <p class="text-sm leading-relaxed text-gray-800 whitespace-pre-wrap">{activeRun.text || "(empty transcript)"}</p>
        {/if}
      </div>
    {/if}

    <!-- Run History / Model Comparison -->
    {#if runs.length > 1}
      <div class="border border-gray-200 rounded-lg bg-gray-50/70 p-3.5 space-y-2">
        <h2 class="text-xs font-semibold uppercase tracking-wide text-gray-500">
          Model Comparison ({runs.length} runs)
        </h2>
        <div class="space-y-1.5">
          {#each runs as run (run.id)}
            <button
              type="button"
              onclick={() => (activeRunId = run.id)}
              class="w-full text-left px-3 py-2 rounded-md border text-xs transition-colors flex flex-wrap items-baseline justify-between gap-2
                {activeRun?.id === run.id
                  ? 'bg-white border-indigo-400 shadow-2xs'
                  : 'bg-white/60 border-gray-200 hover:bg-white'}"
            >
              <div class="flex items-baseline gap-2 min-w-0">
                <span class="font-mono text-indigo-600 shrink-0">{run.engineLabel}</span>
                <span class="font-medium text-gray-900 shrink-0">{run.modelName}</span>
                <span class="text-gray-500 truncate">{run.text.slice(0, 90)}{run.text.length > 90 ? "…" : ""}</span>
              </div>
              <span class="font-mono text-gray-500 shrink-0">
                {(run.inferenceMs / 1000).toFixed(2)}s · {run.rtf.toFixed(2)}× RTF
              </span>
            </button>
          {/each}
        </div>
      </div>
    {/if}
  {/if}
</div>
