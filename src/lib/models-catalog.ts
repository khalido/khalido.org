/**
 * Unified public LLM catalogue combining:
 * - Vercel AI Gateway (`https://ai-gateway.vercel.sh/v1/models` + `/endpoints`)
 * - OpenRouter (`https://openrouter.ai/api/v1/models` + `/endpoints`)
 * - Hacker News Algolia + Firebase item comments
 *
 * Inspired by KO's `jaldi` `m ` launcher command: newest-first ordering,
 * 10K-in / 1K-out "a call" pricing, live p50 tok/s + TTFT provider rankings,
 * ZDR / CN / quantization flags, newer-in-line detection, and HN threads.
 * All endpoints are public and CORS-enabled (no API key required).
 */

import { getAllOpenRouterModels, type ORModel } from "#lib/agent/openrouter-models.ts";

const VERCEL_CACHE_KEY = "vercel-gateway-models-v1";
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

export type PriceTier = "free" | "cheap" | "medium" | "expensive" | "unpriced";

export interface CatalogModel {
  /** Normalized canonical id (e.g. `anthropic/claude-sonnet-4.6` or `deepseek/deepseek-v3.2`) */
  id: string;
  vercelId?: string;
  openrouterId?: string;
  name: string;
  owner: string;
  description?: string;
  /** Model type: language, image, video, speech, transcription, embedding, reranking, etc. */
  type: string;
  /** Unix ms release date (Vercel `released` preferred over OpenRouter `created`) */
  releasedMs?: number;
  knowledgeCutoff?: string | null;
  contextWindow?: number;
  maxTokens?: number;
  inputModalities: string[];
  outputModalities: string[];
  reasoning: boolean;
  reasoningEfforts: string[];
  supportsTools: boolean;
  structuredOutput: boolean;
  isOpenWeight: boolean;
  huggingFaceId?: string | null;
  zdr?: "all" | "some" | "none";
  noTraining?: "all" | "some" | "none";
  /** List price in USD per 1M tokens */
  price?: {
    input: number;
    output: number;
    cacheRead?: number;
    cacheWrite?: number;
  };
  /** Audio transcription rate if applicable ($/sec) */
  transcriptionPerSec?: number;
  sources: ("vercel" | "openrouter")[];
}

export interface ProviderEndpoint {
  source: "vercel" | "openrouter";
  name: string;
  price?: {
    input: number;
    output: number;
    cacheRead?: number;
  };
  tokensPerSecond?: number;
  latencyMs?: number;
  uptimePct?: number;
  hasZdr?: boolean;
  hasNoTraining?: boolean;
  country?: string | null;
  quantization?: string | null;
  contextLength?: number;
}

export interface HnThread {
  id: string;
  title: string;
  points: number;
  comments: number;
  createdAt?: string;
  url: string;
}

export interface HnComment {
  id: string;
  author: string;
  text: string;
  replies: number;
  url: string;
}

interface RawVercelModel {
  id: string;
  name?: string;
  description?: string;
  owned_by?: string;
  released?: number;
  created?: number;
  context_window?: number;
  max_tokens?: number;
  type?: string;
  zdr?: "all" | "some" | "none";
  no_training?: "all" | "some" | "none";
  tags?: string[];
  modalities?: { input?: string[]; output?: string[] };
  supported_parameters?: string[];
  reasoning_options?: { supported_efforts?: string[] } | Array<{ type?: string; values?: string[] }>;
  knowledge?: string;
  pricing?: {
    input?: string;
    output?: string;
    input_cache_read?: string;
    input_cache_write?: string;
    transcription_duration_cost_per_second?: string;
  };
}

function toPerMillion(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || raw === "") return undefined;
  const n = typeof raw === "number" ? raw : parseFloat(String(raw));
  if (!Number.isFinite(n) || n < 0) return undefined;
  return n * 1e6;
}

function extractEfforts(raw: RawVercelModel["reasoning_options"]): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    const effort = raw.find((r) => r?.type === "effort" && Array.isArray(r.values));
    return effort?.values ?? [];
  }
  if (Array.isArray(raw.supported_efforts)) return raw.supported_efforts;
  return [];
}

/** Normalize model IDs so Vercel + OpenRouter entries merge cleanly when they refer to the same model. */
function normalizeKey(id: string): string {
  return id
    .toLowerCase()
    .replace(/:free$|:exacto$|:extended$|:thinking$|:beta$/, "")
    .replace(/\./g, "-");
}

async function fetchVercelModels(forceRefresh = false): Promise<RawVercelModel[]> {
  if (!forceRefresh) {
    try {
      const cached = JSON.parse(localStorage.getItem(VERCEL_CACHE_KEY) || "null");
      if (cached?.ts && Date.now() - cached.ts < CACHE_TTL_MS && Array.isArray(cached.models) && cached.models.length) {
        return cached.models;
      }
    } catch {}
  }

  const res = await fetch("https://ai-gateway.vercel.sh/v1/models");
  if (!res.ok) throw new Error(`Vercel AI Gateway: ${res.status}`);
  const { data } = (await res.json()) as any;
  const models: RawVercelModel[] = Array.isArray(data) ? data : [];

  try {
    localStorage.setItem(VERCEL_CACHE_KEY, JSON.stringify({ ts: Date.now(), models }));
  } catch {}
  return models;
}

/** Fetch and merge both public catalogues (Vercel AI Gateway + OpenRouter), sorted newest first. */
export async function fetchUnifiedModels(forceRefresh = false): Promise<{
  models: CatalogModel[];
  counts: { vercel: number; openrouter: number; merged: number };
  warnings: string[];
}> {
  const warnings: string[] = [];
  const [vercelRes, orRes] = await Promise.allSettled([
    fetchVercelModels(forceRefresh),
    getAllOpenRouterModels(forceRefresh),
  ]);

  const vercelList = vercelRes.status === "fulfilled" ? vercelRes.value : [];
  const orList = orRes.status === "fulfilled" ? orRes.value : [];

  if (vercelRes.status === "rejected") warnings.push(`Vercel Gateway unavailable: ${vercelRes.reason?.message ?? vercelRes.reason}`);
  if (orRes.status === "rejected") warnings.push(`OpenRouter unavailable: ${orRes.reason?.message ?? orRes.reason}`);

  const byKey = new Map<string, CatalogModel>();

  for (const v of vercelList) {
    const owner = v.owned_by || v.id.split("/")[0] || "unknown";
    const tags = v.tags ?? [];
    const inPrice = toPerMillion(v.pricing?.input);
    const outPrice = toPerMillion(v.pricing?.output);
    const cacheRead = toPerMillion(v.pricing?.input_cache_read);
    const cacheWrite = toPerMillion(v.pricing?.input_cache_write);
    const perSec = v.pricing?.transcription_duration_cost_per_second
      ? parseFloat(v.pricing.transcription_duration_cost_per_second)
      : undefined;

    const entry: CatalogModel = {
      id: v.id,
      vercelId: v.id,
      name: v.name || v.id,
      owner,
      description: v.description?.replace(/\s+/g, " ").trim() || undefined,
      type: v.type || "language",
      releasedMs: typeof v.released === "number" && v.released > 0 ? v.released * 1000 : undefined,
      knowledgeCutoff: v.knowledge ?? null,
      contextWindow: v.context_window,
      maxTokens: v.max_tokens,
      inputModalities: v.modalities?.input?.length ? v.modalities.input : ["text"],
      outputModalities: v.modalities?.output?.length ? v.modalities.output : ["text"],
      reasoning: tags.includes("reasoning") || extractEfforts(v.reasoning_options).length > 0,
      reasoningEfforts: extractEfforts(v.reasoning_options),
      supportsTools: tags.includes("tool-use") || Boolean(v.supported_parameters?.includes("tools")),
      structuredOutput: tags.includes("structured-output"),
      isOpenWeight: tags.includes("open-weights"),
      zdr: v.zdr,
      noTraining: v.no_training,
      price:
        inPrice !== undefined && outPrice !== undefined
          ? { input: inPrice, output: outPrice, cacheRead, cacheWrite }
          : undefined,
      transcriptionPerSec: Number.isFinite(perSec) && (perSec ?? 0) > 0 ? perSec : undefined,
      sources: ["vercel"],
    };
    byKey.set(normalizeKey(v.id), entry);
  }

  for (const o of orList as ORModel[]) {
    const isFreeVariant = o.id.endsWith(":free");
    const key = isFreeVariant ? o.id.toLowerCase() : normalizeKey(o.id);
    const existing = byKey.get(key);

    if (existing && !isFreeVariant) {
      existing.openrouterId = o.id;
      if (!existing.sources.includes("openrouter")) existing.sources.push("openrouter");
      if (!existing.description && o.description) existing.description = o.description.replace(/\s+/g, " ").trim();
      if (!existing.huggingFaceId && o.huggingFaceId) existing.huggingFaceId = o.huggingFaceId;
      if (o.isOpenWeight) existing.isOpenWeight = true;
      if (!existing.knowledgeCutoff && o.knowledgeCutoff) existing.knowledgeCutoff = o.knowledgeCutoff;
      if (!existing.price && (o.cost.input > 0 || o.cost.output > 0)) {
        existing.price = {
          input: o.cost.input,
          output: o.cost.output,
          cacheRead: o.cost.cacheRead || undefined,
          cacheWrite: o.cost.cacheWrite || undefined,
        };
      } else if (existing.price && !existing.price.cacheRead && o.cost.cacheRead > 0) {
        existing.price.cacheRead = o.cost.cacheRead;
      }
      if (!existing.releasedMs && o.created) existing.releasedMs = o.created * 1000;
      continue;
    }

    const owner = o.id.split("/")[0] || "unknown";
    const entry: CatalogModel = {
      id: o.id,
      openrouterId: o.id,
      name: o.name,
      owner,
      description: o.description?.replace(/\s+/g, " ").trim() || undefined,
      type: o.output.includes("image") && !o.output.includes("text") ? "image" : "language",
      releasedMs: o.created ? o.created * 1000 : undefined,
      knowledgeCutoff: o.knowledgeCutoff ?? null,
      contextWindow: o.contextWindow,
      maxTokens: o.maxTokens,
      inputModalities: o.input.length ? o.input : ["text"],
      outputModalities: o.output.length ? o.output : ["text"],
      reasoning: o.reasoning,
      reasoningEfforts: [],
      supportsTools: o.supportsTools,
      structuredOutput: false,
      isOpenWeight: o.isOpenWeight,
      huggingFaceId: o.huggingFaceId ?? null,
      price: {
        input: o.cost.input,
        output: o.cost.output,
        cacheRead: o.cost.cacheRead || undefined,
        cacheWrite: o.cost.cacheWrite || undefined,
      },
      sources: ["openrouter"],
    };
    byKey.set(key, entry);
  }

  const models = Array.from(byKey.values()).sort((a, b) => {
    const ar = a.releasedMs ?? 0;
    const br = b.releasedMs ?? 0;
    if (ar !== br) return br - ar;
    return a.name.localeCompare(b.name);
  });

  return {
    models,
    counts: { vercel: vercelList.length, openrouter: orList.length, merged: models.length },
    warnings,
  };
}

// ---- Pricing & formatting helpers (mirroring jaldi's ModelPrice.swift) ----

export function callCostUsd(
  price: { input: number; output: number } | undefined,
  inputTokens = 10_000,
  outputTokens = 1_000,
): number | null {
  if (!price) return null;
  return (price.input * inputTokens + price.output * outputTokens) / 1_000_000;
}

export function formatCallCost(usd: number | null): string {
  if (usd === null || !Number.isFinite(usd)) return "–";
  if (usd === 0) return "free";
  if (usd >= 1) return `$${usd.toFixed(2)}`;
  const cents = usd * 100;
  if (cents >= 1) return `${cents >= 10 ? cents.toFixed(0) : cents.toFixed(1).replace(/\.0$/, "")}¢`;
  if (cents < 0.005) return "<0.01¢";
  return `${cents.toFixed(2)}¢`;
}

export function formatPerMillion(val: number): string {
  if (val === 0) return "$0";
  if (val >= 1 && Math.abs(val - Math.round(val)) < 1e-6) return `$${Math.round(val)}`;
  if (val >= 1) return `$${val.toFixed(2).replace(/0$/, "")}`;
  if (val >= 0.01) return `$${val.toFixed(2)}`;
  return `$${val.toFixed(3)}`;
}

export function formatInOut(price?: { input: number; output: number }): string {
  if (!price) return "–";
  if (price.input === 0 && price.output === 0) return "free";
  return `${formatPerMillion(price.input)} / ${formatPerMillion(price.output)}`;
}

export function priceTierOf(price?: { input: number; output: number }): PriceTier {
  if (!price) return "unpriced";
  if (price.input === 0 && price.output === 0) return "free";
  if (price.output < 1) return "cheap";
  if (price.output < 10) return "medium";
  return "expensive";
}

export function formatContext(tokens?: number): string {
  if (!tokens) return "–";
  if (tokens >= 1_000_000) {
    const m = tokens / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1).replace(/\.0$/, "")}M`;
  }
  return `${Math.round(tokens / 1_000)}K`;
}

export function isNewRelease(releasedMs?: number, nowMs = Date.now()): boolean {
  if (!releasedMs) return false;
  return nowMs - releasedMs < 14 * 86_400_000;
}

export function formatReleaseAge(releasedMs?: number, nowMs = Date.now()): string {
  if (!releasedMs) return "";
  const diffDays = Math.floor((nowMs - releasedMs) / 86_400_000);
  if (diffDays <= 0) return "today";
  if (diffDays === 1) return "yesterday";
  if (diffDays < 14) return `${diffDays}d ago`;
  if (diffDays < 60) return `${Math.floor(diffDays / 7)}w ago`;
  return new Date(releasedMs).toLocaleDateString("en-AU", { month: "short", year: "numeric" });
}

export function formatExactDate(releasedMs?: number): string {
  if (!releasedMs) return "–";
  return new Date(releasedMs).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });
}

/**
 * Detect whether a newer model in the same product line exists (e.g. `claude-sonnet-4` -> `claude-sonnet-4.6`),
 * mirroring jaldi's superseded dimming & "Newer: ..." link.
 */
export function familyKeyOf(model: CatalogModel): string {
  const slug = model.id.split("/").pop()?.toLowerCase() ?? model.id.toLowerCase();
  const stripped = slug
    .replace(/-\d{4}-?\d{2}-?\d{2}$/, "")
    .replace(/-\d{4}$/, "")
    .replace(/\d+(?:\.\d+)*/g, "#")
    .replace(/-+/g, "-");
  return `${model.owner.toLowerCase()}/${stripped}`;
}

export function findNewerInLine(model: CatalogModel, all: CatalogModel[]): CatalogModel | null {
  if (!model.releasedMs) return null;
  const fam = familyKeyOf(model);
  let best: CatalogModel | null = null;
  for (const other of all) {
    if (other.id === model.id || !other.releasedMs) continue;
    if (other.releasedMs <= model.releasedMs) continue;
    if (familyKeyOf(other) === fam) {
      if (!best || other.releasedMs > (best.releasedMs ?? 0)) best = other;
    }
  }
  return best;
}

export function artificialAnalysisUrl(modelId: string): string {
  const slug = (modelId.split("/").pop() ?? modelId).toLowerCase().replace(/\./g, "-").replace(/:.+$/, "");
  return `https://artificialanalysis.ai/models/${slug}`;
}

// ---- Live per-model provider endpoints (Vercel AI Gateway + OpenRouter) ----

export async function fetchModelEndpoints(
  model: CatalogModel,
  inputTokens = 10_000,
  outputTokens = 1_000,
): Promise<ProviderEndpoint[]> {
  const tasks: Promise<ProviderEndpoint[]>[] = [];

  if (model.vercelId) {
    tasks.push(
      fetch(`https://ai-gateway.vercel.sh/v1/models/${model.vercelId}/endpoints`)
        .then((r) => (r.ok ? (r.json() as Promise<any>) : null))
        .then((json: any) => {
          const list = json?.data?.endpoints;
          if (!Array.isArray(list)) return [];
          return list.map((ep: any): ProviderEndpoint => {
            const input = toPerMillion(ep.pricing?.prompt);
            const output = toPerMillion(ep.pricing?.completion);
            const cacheRead = toPerMillion(ep.pricing?.input_cache_read);
            return {
              source: "vercel",
              name: ep.provider_name || ep.name || "unknown",
              price: input !== undefined && output !== undefined ? { input, output, cacheRead } : undefined,
              tokensPerSecond: typeof ep.throughput_last_1h?.p50 === "number" ? ep.throughput_last_1h.p50 : undefined,
              latencyMs: typeof ep.latency_last_1h?.p50 === "number" ? ep.latency_last_1h.p50 : undefined,
              uptimePct: typeof ep.uptime_last_1d === "number" ? ep.uptime_last_1d : undefined,
              hasZdr: ep.has_zdr === true,
              hasNoTraining: ep.has_no_training === true,
              country: ep.headquarters_country ?? null,
              quantization: ep.quantization ?? null,
              contextLength: ep.context_length,
            };
          });
        })
        .catch(() => []),
    );
  }

  if (model.openrouterId) {
    const cleanOrId = model.openrouterId.replace(/:free$/, "");
    tasks.push(
      fetch(`https://openrouter.ai/api/v1/models/${cleanOrId}/endpoints`)
        .then((r) => (r.ok ? (r.json() as Promise<any>) : null))
        .then((json: any) => {
          const list = json?.data?.endpoints;
          if (!Array.isArray(list)) return [];
          return list.map((ep: any): ProviderEndpoint => {
            const input = toPerMillion(ep.pricing?.prompt);
            const output = toPerMillion(ep.pricing?.completion);
            const cacheRead = toPerMillion(ep.pricing?.input_cache_read);
            return {
              source: "openrouter",
              name: ep.provider_name || ep.name || "unknown",
              price: input !== undefined && output !== undefined ? { input, output, cacheRead } : undefined,
              tokensPerSecond: typeof ep.throughput_last_30m?.p50 === "number" ? ep.throughput_last_30m.p50 : undefined,
              latencyMs: typeof ep.latency_last_30m?.p50 === "number" ? ep.latency_last_30m.p50 : undefined,
              uptimePct: typeof ep.uptime_last_30m === "number" ? ep.uptime_last_30m : undefined,
              hasZdr: ep.supports_zdr === true,
              quantization: ep.quantization ?? null,
              contextLength: ep.context_length,
            };
          });
        })
        .catch(() => []),
    );
  }

  const results = (await Promise.all(tasks)).flat();

  // Rank: cheapest call first, fastest tok/s first on a tie (exact jaldi ranking)
  return results.sort((a, b) => {
    const ac = callCostUsd(a.price, inputTokens, outputTokens);
    const bc = callCostUsd(b.price, inputTokens, outputTokens);
    if (ac !== null && bc !== null && Math.abs(ac - bc) > 1e-9) return ac - bc;
    if (ac !== null && bc === null) return -1;
    if (ac === null && bc !== null) return 1;
    return (b.tokensPerSecond ?? -1) - (a.tokensPerSecond ?? -1);
  });
}

// ---- Hacker News discussion (Algolia + top comments) ----

function stripHtml(html: string): string {
  const div = document.createElement("div");
  div.innerHTML = html;
  return (div.textContent || "").replace(/\s+/g, " ").trim();
}

export async function fetchModelHnThreads(model: CatalogModel): Promise<{
  threads: HnThread[];
  topComments: HnComment[];
}> {
  const cleanName = model.name
    .replace(/^[^:]+:\s*/, "")
    .replace(/\s*\(free\)\s*$/i, "")
    .trim();

  const q = encodeURIComponent(cleanName);
  const res = await fetch(
    `https://hn.algolia.com/api/v1/search?query=${q}&tags=story&hitsPerPage=6&numericFilters=points>25`,
  );
  if (!res.ok) return { threads: [], topComments: [] };
  const json = (await res.json()) as any;
  const hits: any[] = Array.isArray(json.hits) ? json.hits : [];

  const threads: HnThread[] = hits
    .filter((h) => h.objectID && h.title)
    .sort((a, b) => (b.points ?? 0) - (a.points ?? 0))
    .slice(0, 4)
    .map((h) => ({
      id: String(h.objectID),
      title: String(h.title),
      points: Number(h.points ?? 0),
      comments: Number(h.num_comments ?? 0),
      createdAt: h.created_at,
      url: `https://news.ycombinator.com/item?id=${h.objectID}`,
    }));

  if (threads.length === 0) return { threads: [], topComments: [] };

  // Fetch top 3 comments of the highest-ranked thread via Algolia items endpoint
  try {
    const itemRes = await fetch(`https://hn.algolia.com/api/v1/items/${threads[0].id}`);
    if (!itemRes.ok) return { threads, topComments: [] };
    const item = (await itemRes.json()) as any;
    const children: any[] = Array.isArray(item.children) ? item.children : [];
    const topComments: HnComment[] = children
      .filter((c) => c?.text && c?.author && !c.deleted)
      .slice(0, 3)
      .map((c) => ({
        id: String(c.id),
        author: String(c.author),
        text: stripHtml(String(c.text)),
        replies: Array.isArray(c.children) ? c.children.length : 0,
        url: `https://news.ycombinator.com/item?id=${c.id}`,
      }));
    return { threads, topComments };
  } catch {
    return { threads, topComments: [] };
  }
}

/** Build a clean copy-pasteable markdown summary (like jaldi's `⏎ copies the summary`). */
export function buildMarkdownSummary(
  model: CatalogModel,
  endpoints: ProviderEndpoint[],
  threads: HnThread[],
  inputTokens = 10_000,
  outputTokens = 1_000,
): string {
  const cheapest = endpoints.find((e) => e.price) ?? null;
  const fastest = endpoints.reduce<ProviderEndpoint | null>(
    (best, e) => (e.tokensPerSecond && (!best || e.tokensPerSecond > (best.tokensPerSecond ?? 0)) ? e : best),
    null,
  );
  const price = cheapest?.price ?? model.price;
  const call = callCostUsd(price, inputTokens, outputTokens);

  const lines = [
    `## ${model.name} (\`${model.id}\`)`,
    model.description ? `\n${model.description}` : "",
    "",
    `- **Price:** ${formatInOut(price)} per M tokens (${formatCallCost(call)} for ${Math.round(inputTokens / 1000)}K in / ${Math.round(outputTokens / 1000)}K out)`,
    `- **Context:** ${formatContext(model.contextWindow)}${model.maxTokens ? ` (max out ${formatContext(model.maxTokens)})` : ""}`,
    `- **Released:** ${formatExactDate(model.releasedMs)}${model.knowledgeCutoff ? ` · knowledge ${model.knowledgeCutoff}` : ""}`,
    `- **Modalities:** ${model.inputModalities.join(", ")} → ${model.outputModalities.join(", ")}${model.reasoning ? ` · reasoning${model.reasoningEfforts.length ? ` (${model.reasoningEfforts.join("/")})` : ""}` : ""}`,
    fastest?.tokensPerSecond ? `- **Fastest provider:** ${fastest.name} (${Math.round(fastest.tokensPerSecond)} tok/s)` : "",
    threads[0] ? `- **Top HN thread:** [${threads[0].title}](${threads[0].url}) (${threads[0].points} pts, ${threads[0].comments} comments)` : "",
  ];
  return lines.filter((l) => l !== "").join("\n");
}
