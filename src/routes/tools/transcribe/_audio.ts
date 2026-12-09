import type { TranscriptResult } from "./_models";

export const TARGET_SAMPLE_RATE = 16_000;

export interface DecodedAudio {
  pcm: Float32Array;
  sampleRate: number;
  durationSec: number;
  peaks: Float32Array;
}

/**
 * Decode any browser-supported audio or video File/Blob into 16 kHz mono PCM
 * plus downsampled amplitude peaks for waveform rendering.
 */
export async function decodeFileToMono16k(
  file: Blob,
  peakBuckets = 240,
): Promise<DecodedAudio> {
  const arrayBuf = await file.arrayBuffer();
  const decodeCtx = new AudioContext();
  try {
    const decoded = await decodeCtx.decodeAudioData(arrayBuf);
    const frameCount = Math.max(1, Math.ceil(decoded.duration * TARGET_SAMPLE_RATE));
    const offline = new OfflineAudioContext(1, frameCount, TARGET_SAMPLE_RATE);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start(0);
    const rendered = await offline.startRendering();
    const pcm = rendered.getChannelData(0).slice();
    return {
      pcm,
      sampleRate: TARGET_SAMPLE_RATE,
      durationSec: pcm.length / TARGET_SAMPLE_RATE,
      peaks: computePeaks(pcm, peakBuckets),
    };
  } finally {
    await decodeCtx.close().catch(() => {});
  }
}

export function computePeaks(pcm: Float32Array, buckets = 240): Float32Array {
  const peaks = new Float32Array(buckets);
  if (pcm.length === 0) return peaks;
  const step = Math.max(1, Math.floor(pcm.length / buckets));
  for (let b = 0; b < buckets; b++) {
    const start = b * step;
    const end = Math.min(pcm.length, start + step);
    let max = 0;
    for (let i = start; i < end; i++) {
      const v = Math.abs(pcm[i]);
      if (v > max) max = v;
    }
    peaks[b] = max;
  }
  return peaks;
}

/** Linear resample mono Float32Array from `fromRate` to `toRate`. */
export function resampleMono(
  input: Float32Array,
  fromRate: number,
  toRate = TARGET_SAMPLE_RATE,
): Float32Array {
  if (fromRate === toRate) return input;
  const ratio = fromRate / toRate;
  const outLen = Math.max(1, Math.round(input.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = input[idx] ?? 0;
    const s1 = input[Math.min(idx + 1, input.length - 1)] ?? s0;
    out[i] = s0 + (s1 - s0) * frac;
  }
  return out;
}

/** Concatenate an array of Float32Array chunks into one contiguous buffer. */
export function concatFloat32(chunks: Float32Array[]): Float32Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Float32Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

/** Encode mono Float32 PCM into a 16-bit PCM WAV Blob for playback/download. */
export function encodeWav(pcm: Float32Array, sampleRate = TARGET_SAMPLE_RATE): Blob {
  const bytesPerSample = 2;
  const dataSize = pcm.length * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (off: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerSample, true);
  view.setUint16(32, bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < pcm.length; i++) {
    const s = Math.max(-1, Math.min(1, pcm[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }
  return new Blob([buffer], { type: "audio/wav" });
}

export function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function formatTimestamp(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s < 10 ? "0" : ""}${s.toFixed(1)}`;
}

function formatSrtTime(seconds: number): string {
  const msTotal = Math.max(0, Math.round(seconds * 1000));
  const h = Math.floor(msTotal / 3_600_000);
  const m = Math.floor((msTotal % 3_600_000) / 60_000);
  const s = Math.floor((msTotal % 60_000) / 1000);
  const ms = msTotal % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

/** Build an SRT subtitle file from word timestamps (grouped into ~8-word cues) or whole text. */
export function toSrt(result: TranscriptResult): string {
  if (result.words.length === 0) {
    return `1\n${formatSrtTime(0)} --> ${formatSrtTime(result.audioDurationSec || 5)}\n${result.text.trim()}\n`;
  }
  const lines: string[] = [];
  const cueSize = 8;
  let idx = 1;
  for (let i = 0; i < result.words.length; i += cueSize) {
    const slice = result.words.slice(i, i + cueSize);
    const start = slice[0].start;
    const end = slice[slice.length - 1].end || start + 0.5;
    const text = slice.map((w) => w.text).join(" ").trim();
    if (!text) continue;
    lines.push(`${idx++}\n${formatSrtTime(start)} --> ${formatSrtTime(end)}\n${text}\n`);
  }
  return lines.join("\n");
}

export function downloadText(filename: string, content: string, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Inline AudioWorklet processor URL for clean low-latency mono PCM capture. */
export function createMicWorkletUrl(): string {
  const src = `
class PcmCaptureProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0]?.[0];
    if (channel && channel.length > 0) {
      let sum = 0;
      for (let i = 0; i < channel.length; i++) sum += channel[i] * channel[i];
      const rms = Math.sqrt(sum / channel.length);
      const copy = new Float32Array(channel);
      this.port.postMessage({ samples: copy, rms }, [copy.buffer]);
    }
    return true;
  }
}
registerProcessor('pcm-capture-processor', PcmCaptureProcessor);
`;
  return URL.createObjectURL(new Blob([src], { type: "application/javascript" }));
}
