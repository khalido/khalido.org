export type EngineId = "transformers" | "parakeet" | "moonshine-js";

export interface ModelChunkConfig {
  /** Minimum utterance length before running live inference (avoids Whisper hallucinations / Moonshine <1s empty bug). */
  minChunkSec: number;
  /** Maximum live utterance length before forcing a commit (stays safely inside model training/window limits). */
  maxChunkSec: number;
  /** Short silence pause to trigger a speculative live update (ms). */
  shortPauseMs: number;
  /** Longer silence pause to commit the utterance and reset the buffer (ms). */
  longPauseMs: number;
  /** Periodic live refresh while speaking continuously without pausing (ms). */
  periodicMs: number;
}

export interface AsrModelSpec {
  id: string;
  engine: EngineId;
  engineLabel: string;
  name: string;
  repoOrKey: string;
  sizeLabel: string;
  languages: string;
  timestamps: boolean;
  streamingNative?: boolean;
  defaultDevice: "webgpu" | "wasm";
  /** Hint for Transformers.js Whisper models that accept language / chunking */
  isWhisper?: boolean;
  chunking: ModelChunkConfig;
  notes: string;
}

export interface TranscriptWord {
  text: string;
  start: number;
  end: number;
  confidence?: number;
}

export interface TranscriptResult {
  text: string;
  words: TranscriptWord[];
  audioDurationSec: number;
  inferenceMs: number;
  rtf: number;
  backend: string;
}

export interface AsrRun extends TranscriptResult {
  id: string;
  modelId: string;
  modelName: string;
  engineLabel: string;
  sourceLabel: string;
  createdAt: Date;
}

export interface LoadProgress {
  file: string;
  loaded: number;
  total: number;
  percent: number;
  status: string;
}

const MOONSHINE_CHUNKING: ModelChunkConfig = {
  minChunkSec: 1.0,
  maxChunkSec: 20,
  shortPauseMs: 350,
  longPauseMs: 1000,
  periodicMs: 2000,
};

const WHISPER_SMALL_CHUNKING: ModelChunkConfig = {
  minChunkSec: 1.2,
  maxChunkSec: 25,
  shortPauseMs: 550,
  longPauseMs: 1400,
  periodicMs: 2800,
};

const WHISPER_TURBO_CHUNKING: ModelChunkConfig = {
  minChunkSec: 1.2,
  maxChunkSec: 25,
  shortPauseMs: 650,
  longPauseMs: 1450,
  periodicMs: 3000,
};

const PARAKEET_CHUNKING: ModelChunkConfig = {
  minChunkSec: 1.0,
  maxChunkSec: 30,
  shortPauseMs: 400,
  longPauseMs: 1200,
  periodicMs: 2200,
};

export const ASR_MODELS: AsrModelSpec[] = [
  {
    id: "tf-moonshine-base",
    engine: "transformers",
    engineLabel: "Transformers.js",
    name: "Moonshine Base",
    repoOrKey: "onnx-community/moonshine-base-ONNX",
    sizeLabel: "~65 MB",
    languages: "English",
    timestamps: false,
    defaultDevice: "webgpu",
    chunking: MOONSHINE_CHUNKING,
    notes: "Fast, small default — variable-length encoder (4–20s sweet spot) via Transformers.js v4.",
  },
  {
    id: "tf-whisper-small",
    engine: "transformers",
    engineLabel: "Transformers.js",
    name: "Whisper Small",
    repoOrKey: "onnx-community/whisper-small",
    sizeLabel: "~220 MB",
    languages: "99 languages",
    timestamps: true,
    defaultDevice: "webgpu",
    isWhisper: true,
    chunking: WHISPER_SMALL_CHUNKING,
    notes: "Balanced multilingual model with word timestamps. Record mode avoids Whisper's short-chunk quirks.",
  },
  {
    id: "tf-whisper-turbo",
    engine: "transformers",
    engineLabel: "Transformers.js",
    name: "Whisper Large v3 Turbo",
    repoOrKey: "onnx-community/whisper-large-v3-turbo",
    sizeLabel: "~560 MB",
    languages: "99 languages",
    timestamps: true,
    defaultDevice: "webgpu",
    isWhisper: true,
    chunking: WHISPER_TURBO_CHUNKING,
    notes: "High accuracy multilingual Whisper; shines in Record (full context) mode on desktop WebGPU.",
  },
  {
    id: "pk-v2",
    engine: "parakeet",
    engineLabel: "Parakeet.js",
    name: "Parakeet TDT 0.6B v2",
    repoOrKey: "parakeet-tdt-0.6b-v2",
    sizeLabel: "~670 MB",
    languages: "English",
    timestamps: true,
    defaultDevice: "webgpu",
    chunking: PARAKEET_CHUNKING,
    notes: "NVIDIA Parakeet TDT — WebGPU encoder + WASM decoder, native timestamps & confidences (up to 60s single pass).",
  },
  {
    id: "pk-v3",
    engine: "parakeet",
    engineLabel: "Parakeet.js",
    name: "Parakeet TDT 0.6B v3",
    repoOrKey: "parakeet-tdt-0.6b-v3",
    sizeLabel: "~670 MB",
    languages: "13 languages",
    timestamps: true,
    defaultDevice: "webgpu",
    chunking: PARAKEET_CHUNKING,
    notes: "Multilingual Parakeet TDT (EN/EU/CJK) with native word timestamps.",
  },
  {
    id: "ms-tiny",
    engine: "moonshine-js",
    engineLabel: "MoonshineJS",
    name: "Moonshine Tiny (WASM)",
    repoOrKey: "model/tiny",
    sizeLabel: "~34 MB",
    languages: "English",
    timestamps: false,
    streamingNative: true,
    defaultDevice: "wasm",
    chunking: MOONSHINE_CHUNKING,
    notes: "Smallest download — pure WASM, works without WebGPU, native streaming in Live mode.",
  },
  {
    id: "ms-base",
    engine: "moonshine-js",
    engineLabel: "MoonshineJS",
    name: "Moonshine Base (WASM)",
    repoOrKey: "model/base",
    sizeLabel: "~65 MB",
    languages: "English",
    timestamps: false,
    streamingNative: true,
    defaultDevice: "wasm",
    chunking: MOONSHINE_CHUNKING,
    notes: "MoonshineJS standalone runtime with built-in streaming mic mode.",
  },
];

export const DEFAULT_MODEL_ID = "tf-moonshine-base";

export function getModelSpec(id: string): AsrModelSpec {
  return ASR_MODELS.find((m) => m.id === id) ?? ASR_MODELS[0];
}
