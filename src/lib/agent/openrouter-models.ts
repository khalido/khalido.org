/**
 * Live OpenRouter model list with a 1-hour localStorage cache.
 *
 * pi-ai's getBuiltinModels() is a static registry frozen at the package's
 * release date, so new models never appear. OpenRouter's /models endpoint
 * is public + CORS-enabled (no key needed).
 */

import { getBuiltinModels } from "@earendil-works/pi-ai/providers/all";

const CACHE_KEY = "openrouter-models-v2";
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

export interface ORModel {
  id: string;
  canonicalSlug?: string;
  name: string;
  description?: string;
  api: "openai-completions";
  provider: "openrouter";
  baseUrl: string;
  compat: {
    supportsDeveloperRole?: boolean;
    thinkingFormat: "openrouter";
    cacheControlFormat?: "anthropic";
  };
  reasoning: boolean;
  supportsTools: boolean;
  isOpenWeight: boolean;
  huggingFaceId?: string | null;
  created?: number; // unix seconds
  knowledgeCutoff?: string | null;
  input: ("text" | "image")[]
  output: string[];
  cost: { input: number; output: number; cacheRead: number; cacheWrite: number };
  contextWindow: number;
  maxTokens: number;
}

/** Picker-friendly subset, used by ModelPicker */
export interface ModelInfo {
  id: string;
  name: string;
  reasoning: boolean;
  costIn: number;
  costOut: number;
  contextWindow: number;
}

export function toModelInfo(m: ORModel): ModelInfo {
  return {
    id: m.id,
    name: m.name,
    reasoning: m.reasoning,
    costIn: m.cost.input,
    costOut: m.cost.output,
    contextWindow: m.contextWindow,
  };
}

function parsePerMillion(raw: unknown): number {
  if (typeof raw !== "string" && typeof raw !== "number") return 0;
  const n = typeof raw === "number" ? raw : parseFloat(raw);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n * 1e6;
}

/**
 * All OpenRouter models (including non-tool, image/audio, and free models),
 * live with a 1h localStorage cache.
 */
export async function getAllOpenRouterModels(forceRefresh = false): Promise<ORModel[]> {
  if (!forceRefresh) {
    try {
      const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
      if (cached?.ts && Date.now() - cached.ts < CACHE_TTL_MS && Array.isArray(cached.models) && cached.models.length) {
        return cached.models;
      }
    } catch {
      // corrupt cache — refetch
    }
  }

  const res = await fetch("https://openrouter.ai/api/v1/models");
  if (!res.ok) throw new Error(`OpenRouter models API: ${res.status}`);
  const { data } = (await res.json()) as any;

  const models: ORModel[] = (data ?? []).map((m: any) => {
    const inputMods: string[] = Array.isArray(m.architecture?.input_modalities)
      ? m.architecture.input_modalities
      : ["text"];
    const outputMods: string[] = Array.isArray(m.architecture?.output_modalities)
      ? m.architecture.output_modalities
      : ["text"];

    return {
      id: m.id,
      canonicalSlug: m.canonical_slug ?? undefined,
      name: m.name ?? m.id,
      description: m.description ?? undefined,
      api: "openai-completions" as const,
      provider: "openrouter" as const,
      baseUrl: "https://openrouter.ai/api/v1",
      compat: {
        // supportsDeveloperRole deliberately unset — pi-ai auto-detects it
        // per model family (openai/anthropic ids use the "developer" role)
        thinkingFormat: "openrouter" as const,
        ...(m.id.startsWith("anthropic/") ? { cacheControlFormat: "anthropic" as const } : {}),
      },
      reasoning: Boolean(m.supported_parameters?.includes("reasoning") || m.reasoning),
      supportsTools: Boolean(m.supported_parameters?.includes("tools")),
      isOpenWeight: Boolean(m.is_open_weight || m.hugging_face_id),
      huggingFaceId: m.hugging_face_id ?? null,
      created: typeof m.created === "number" ? m.created : undefined,
      knowledgeCutoff: m.knowledge_cutoff ?? null,
      input: inputMods,
      output: outputMods,
      cost: {
        input: parsePerMillion(m.pricing?.prompt),
        output: parsePerMillion(m.pricing?.completion),
        cacheRead: parsePerMillion(m.pricing?.input_cache_read),
        cacheWrite: parsePerMillion(m.pricing?.input_cache_write),
      },
      contextWindow: m.context_length ?? 128_000,
      maxTokens: m.top_provider?.max_completion_tokens ?? 16_000,
    };
  });

  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), models }));
  } catch {
    // storage quota full — keep working from memory
  }
  return models;
}

/**
 * Tool-calling OpenRouter models, live with a 1h cache. Falls back to pi-ai's
 * builtin (static) registry when the API is unreachable, so it always resolves.
 */
export async function getOpenRouterModels(): Promise<ORModel[]> {
  try {
    const all = await getAllOpenRouterModels();
    return all.filter((m) => m.supportsTools);
  } catch {
    return getBuiltinModels("openrouter") as unknown as ORModel[];
  }
}

/** Look up one tool-calling model by id from the same cached list. */
export async function getOpenRouterModel(id: string): Promise<ORModel | undefined> {
  const models = await getOpenRouterModels();
  return models.find((m) => m.id === id);
}
