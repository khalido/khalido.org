<script lang="ts">
  import { onMount } from "svelte";
  import { ToggleGroup } from "bits-ui";
  import {
    artificialAnalysisUrl,
    buildMarkdownSummary,
    callCostUsd,
    familyKeyOf,
    fetchModelEndpoints,
    fetchModelHnThreads,
    fetchUnifiedModels,
    findNewerInLine,
    formatCallCost,
    formatContext,
    formatExactDate,
    formatInOut,
    formatPerMillion,
    formatReleaseAge,
    isNewRelease,
    priceTierOf,
    type CatalogModel,
    type HnComment,
    type HnThread,
    type ProviderEndpoint,
  } from "#lib/models-catalog.ts";

  type SourceFilter = "all" | "vercel" | "openrouter";
  type SortMode = "newest" | "cheapest" | "context";

  let models = $state<CatalogModel[]>([]);
  let counts = $state({ vercel: 0, openrouter: 0, merged: 0 });
  let warnings = $state<string[]>([]);
  let loading = $state(true);
  let error = $state("");

  // Search & filters
  let query = $state("");
  let sourceFilter = $state<SourceFilter>("all");
  let sortMode = $state<SortMode>("newest");
  let onlyNew = $state(false);
  let onlyReasoning = $state(false);
  let onlyOpenWeights = $state(false);
  let onlyZdr = $state(false);
  let onlyCheap = $state(false);
  let onlyMedia = $state(false);

  // Selection & detail state
  let selectedId = $state<string | null>(null);
  let endpoints = $state<ProviderEndpoint[]>([]);
  let endpointsLoading = $state(false);
  let showAllProviders = $state(false);
  let hnThreads = $state<HnThread[]>([]);
  let hnComments = $state<HnComment[]>([]);
  let hnLoading = $state(false);

  // Interactive call-cost estimator (defaults to jaldi's 10K in / 1K out!)
  let callInK = $state(10);
  let callOutK = $state(1);
  let callsPerDay = $state(100);

  // UI feedback
  let searchInputEl: HTMLInputElement | undefined = $state();
  let copiedKind = $state<"id" | "summary" | null>(null);
  let detailSeq = 0;

  // Precompute superseded model IDs (dimmed in list, just like jaldi)
  const supersededIds = $derived.by(() => {
    const newestByFamily = new Map<string, number>();
    for (const m of models) {
      if (!m.releasedMs) continue;
      const fam = familyKeyOf(m);
      const cur = newestByFamily.get(fam) ?? 0;
      if (m.releasedMs > cur) newestByFamily.set(fam, m.releasedMs);
    }
    const set = new Set<string>();
    for (const m of models) {
      if (!m.releasedMs) continue;
      const maxRel = newestByFamily.get(familyKeyOf(m)) ?? 0;
      if (maxRel > m.releasedMs) set.add(m.id);
    }
    return set;
  });

  function matchesQuery(m: CatalogModel, q: string): boolean {
    const trimmed = q.trim().toLowerCase();
    if (!trimmed) return true;
    const tokens = trimmed.split(/\s+/).filter(Boolean);
    const haystack = `${m.name} ${m.id} ${m.owner}`.toLowerCase();
    const collapsed = haystack.replace(/[-_.\s/]+/g, "");
    return tokens.every((tok) => {
      const compact = tok.replace(/[-_.\s/]+/g, "");
      return haystack.includes(tok) || (compact.length >= 2 && collapsed.includes(compact));
    });
  }

  const filteredModels = $derived.by(() => {
    const inTok = callInK * 1000;
    const outTok = callOutK * 1000;

    let list = models.filter((m) => {
      if (sourceFilter !== "all" && !m.sources.includes(sourceFilter)) return false;
      if (onlyNew && !isNewRelease(m.releasedMs)) return false;
      if (onlyReasoning && !m.reasoning) return false;
      if (onlyOpenWeights && !m.isOpenWeight) return false;
      if (onlyZdr && m.zdr !== "all" && m.zdr !== "some") return false;
      if (onlyCheap) {
        const tier = priceTierOf(m.price);
        if (tier !== "free" && tier !== "cheap") return false;
      }
      if (onlyMedia) {
        const isMedia =
          m.type !== "language" ||
          m.inputModalities.some((x) => x !== "text") ||
          m.outputModalities.some((x) => x !== "text");
        if (!isMedia) return false;
      }
      return matchesQuery(m, query);
    });

    if (sortMode === "cheapest") {
      list = [...list].sort((a, b) => {
        const ac = callCostUsd(a.price, inTok, outTok);
        const bc = callCostUsd(b.price, inTok, outTok);
        if (ac !== null && bc !== null && ac !== bc) return ac - bc;
        if (ac !== null && bc === null) return -1;
        if (ac === null && bc !== null) return 1;
        return (b.releasedMs ?? 0) - (a.releasedMs ?? 0);
      });
    } else if (sortMode === "context") {
      list = [...list].sort((a, b) => (b.contextWindow ?? 0) - (a.contextWindow ?? 0));
    }

    return list;
  });

  const selectedModel = $derived<CatalogModel | null>(
    models.find((m) => m.id === selectedId) ?? filteredModels[0] ?? null,
  );

  const newerModel = $derived<CatalogModel | null>(
    selectedModel ? findNewerInLine(selectedModel, models) : null,
  );

  // Re-rank loaded endpoints live when user adjusts callInK / callOutK
  const rankedEndpoints = $derived.by(() => {
    const inTok = callInK * 1000;
    const outTok = callOutK * 1000;
    return [...endpoints].sort((a, b) => {
      const ac = callCostUsd(a.price, inTok, outTok);
      const bc = callCostUsd(b.price, inTok, outTok);
      if (ac !== null && bc !== null && Math.abs(ac - bc) > 1e-9) return ac - bc;
      if (ac !== null && bc === null) return -1;
      if (ac === null && bc !== null) return 1;
      return (b.tokensPerSecond ?? -1) - (a.tokensPerSecond ?? -1);
    });
  });

  const cheapestEndpoint = $derived(rankedEndpoints.find((e) => e.price) ?? null);
  const fastestEndpoint = $derived(
    rankedEndpoints.reduce<ProviderEndpoint | null>(
      (best, e) => (e.tokensPerSecond && (!best || e.tokensPerSecond > (best.tokensPerSecond ?? 0)) ? e : best),
      null,
    ),
  );
  const bestLatencyMs = $derived(
    rankedEndpoints.reduce<number | null>(
      (best, e) => (e.latencyMs !== undefined && (best === null || e.latencyMs < best) ? e.latencyMs : best),
      null,
    ),
  );
  const topSpeed = $derived(fastestEndpoint?.tokensPerSecond ?? 0);
  const zdrCount = $derived(rankedEndpoints.filter((e) => e.hasZdr).length);
  const cnCount = $derived(rankedEndpoints.filter((e) => e.country === "CN").length);

  const effectivePrice = $derived(cheapestEndpoint?.price ?? selectedModel?.price);
  const effectiveCallUsd = $derived(callCostUsd(effectivePrice, callInK * 1000, callOutK * 1000));
  const monthlyUsd = $derived(effectiveCallUsd !== null ? effectiveCallUsd * callsPerDay * 30 : null);

  const visibleEndpoints = $derived(showAllProviders ? rankedEndpoints : rankedEndpoints.slice(0, 5));

  async function loadCatalogue(force = false) {
    loading = true;
    error = "";
    try {
      const res = await fetchUnifiedModels(force);
      models = res.models;
      counts = res.counts;
      warnings = res.warnings;

      const params = new URLSearchParams(window.location.search);
      const paramQ = params.get("q");
      const paramM = params.get("m");
      if (paramQ && !query) query = paramQ;
      if (paramM && models.some((m) => m.id === paramM)) {
        selectedId = paramM;
      } else if (!selectedId && models.length > 0) {
        selectedId = models[0].id;
      }
    } catch (e: any) {
      error = e?.message || "Failed to load model catalogues";
    } finally {
      loading = false;
    }
  }

  async function selectModel(model: CatalogModel) {
    selectedId = model.id;
    showAllProviders = false;
    syncUrl();

    const seq = ++detailSeq;
    endpoints = [];
    hnThreads = [];
    hnComments = [];
    endpointsLoading = true;
    hnLoading = true;

    const epPromise = fetchModelEndpoints(model, callInK * 1000, callOutK * 1000).then((list) => {
      if (seq !== detailSeq) return;
      endpoints = list;
      endpointsLoading = false;
    });

    const hnPromise = fetchModelHnThreads(model).then(({ threads, topComments }) => {
      if (seq !== detailSeq) return;
      hnThreads = threads;
      hnComments = topComments;
      hnLoading = false;
    });

    await Promise.allSettled([epPromise, hnPromise]);
  }

  function syncUrl() {
    const url = new URL(window.location.href);
    if (query.trim()) url.searchParams.set("q", query.trim());
    else url.searchParams.delete("q");
    if (selectedId) url.searchParams.set("m", selectedId);
    else url.searchParams.delete("m");
    history.replaceState(null, "", url.pathname + url.search);
  }

  function copy(text: string, kind: "id" | "summary") {
    navigator.clipboard.writeText(text);
    copiedKind = kind;
    setTimeout(() => {
      if (copiedKind === kind) copiedKind = null;
    }, 1500);
  }

  function formatLatency(ms?: number): string {
    if (ms === undefined || !Number.isFinite(ms)) return "–";
    if (ms < 1000) return `${Math.round(ms)}ms`;
    return `${(ms / 1000).toFixed(2).replace(/0$/, "").replace(/\.$/, "")}s`;
  }

  function formatMoney(usd: number | null): string {
    if (usd === null) return "–";
    if (usd === 0) return "$0";
    if (usd < 1) return `$${usd.toFixed(2)}`;
    if (usd < 100) return `$${usd.toFixed(1)}`;
    return `$${Math.round(usd).toLocaleString()}`;
  }

  let lastLoadedDetailId = "";
  $effect(() => {
    if (selectedModel && selectedModel.id !== lastLoadedDetailId) {
      lastLoadedDetailId = selectedModel.id;
      selectModel(selectedModel);
    }
  });

  onMount(() => {
    loadCatalogue(false);

    const onKey = (e: KeyboardEvent) => {
      const inInput = (e.target as HTMLElement)?.matches?.("input, textarea, select");
      if (e.key === "/" && !inInput) {
        e.preventDefault();
        searchInputEl?.focus();
      } else if (e.key === "Escape" && inInput && document.activeElement === searchInputEl) {
        query = "";
        searchInputEl?.blur();
      } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !e.metaKey && !e.ctrlKey) {
        if (filteredModels.length === 0) return;
        const idx = filteredModels.findIndex((m) => m.id === selectedModel?.id);
        const nextIdx =
          e.key === "ArrowDown"
            ? Math.min(filteredModels.length - 1, idx + 1)
            : Math.max(0, idx - 1);
        if (nextIdx !== idx && filteredModels[nextIdx]) {
          e.preventDefault();
          selectModel(filteredModels[nextIdx]);
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });
</script>

<div class="max-w-7xl mx-auto px-4 sm:px-6 py-4 space-y-4">
  <!-- Header & Search Bar -->
  <div class="flex flex-wrap items-baseline justify-between gap-3 border-b border-gray-200 pb-3">
    <div>
      <h1 class="text-2xl font-extrabold text-gray-900 tracking-tight">AI Models</h1>
      <p class="text-xs sm:text-sm text-gray-500 mt-0.5">
        Live catalogue from Vercel AI Gateway ({counts.vercel}) + OpenRouter ({counts.openrouter}) → {counts.merged} models. Live provider tok/s, TTFT, ZDR, call costs &amp; HN threads.
      </p>
    </div>
    <div class="flex items-center gap-2 text-xs">
      <button
        type="button"
        onclick={() => loadCatalogue(true)}
        disabled={loading}
        class="px-2.5 py-1 rounded border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-50"
      >{loading ? "Refreshing…" : "↻ Refresh"}</button>
    </div>
  </div>

  {#if warnings.length > 0}
    <div class="px-3 py-2 rounded bg-amber-50 border border-amber-200 text-xs text-amber-800">
      {warnings.join(" · ")}
    </div>
  {/if}

  {#if error}
    <div class="p-3 rounded bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>
  {/if}

  <!-- Filter Bar -->
  <div class="flex flex-wrap items-center gap-2">
    <div class="relative flex-1 min-w-[220px] max-w-md">
      <input
        bind:this={searchInputEl}
        bind:value={query}
        oninput={syncUrl}
        placeholder="Search models (e.g. gemini 4, claude, deepseek, gpt5)…  /"
        class="w-full px-3 py-1.5 pr-8 border border-gray-300 rounded-md text-sm bg-white outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
      />
      {#if query}
        <button
          type="button"
          onclick={() => {
            query = "";
            syncUrl();
          }}
          class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 text-xs"
        >✕</button>
      {/if}
    </div>

    <ToggleGroup.Root
      type="single"
      value={sourceFilter}
      onValueChange={(v) => {
        if (v === "all" || v === "vercel" || v === "openrouter") sourceFilter = v;
      }}
      class="inline-flex border border-gray-300 rounded-md overflow-hidden text-xs bg-white"
    >
      <ToggleGroup.Item value="all" class="px-2.5 py-1.5 font-medium data-[state=on]:bg-gray-900 data-[state=on]:text-white text-gray-600">All</ToggleGroup.Item>
      <ToggleGroup.Item value="vercel" class="px-2.5 py-1.5 font-medium data-[state=on]:bg-gray-900 data-[state=on]:text-white text-gray-600">Vercel</ToggleGroup.Item>
      <ToggleGroup.Item value="openrouter" class="px-2.5 py-1.5 font-medium data-[state=on]:bg-gray-900 data-[state=on]:text-white text-gray-600">OpenRouter</ToggleGroup.Item>
    </ToggleGroup.Root>

    <ToggleGroup.Root
      type="single"
      value={sortMode}
      onValueChange={(v) => {
        if (v === "newest" || v === "cheapest" || v === "context") sortMode = v;
      }}
      class="inline-flex border border-gray-300 rounded-md overflow-hidden text-xs bg-white"
    >
      <ToggleGroup.Item value="newest" class="px-2.5 py-1.5 font-medium data-[state=on]:bg-indigo-600 data-[state=on]:text-white text-gray-600">Newest</ToggleGroup.Item>
      <ToggleGroup.Item value="cheapest" class="px-2.5 py-1.5 font-medium data-[state=on]:bg-indigo-600 data-[state=on]:text-white text-gray-600">Cheapest</ToggleGroup.Item>
      <ToggleGroup.Item value="context" class="px-2.5 py-1.5 font-medium data-[state=on]:bg-indigo-600 data-[state=on]:text-white text-gray-600">Context</ToggleGroup.Item>
    </ToggleGroup.Root>

    <!-- Quick toggle chips -->
    <div class="flex flex-wrap items-center gap-1.5 text-xs">
      <button
        type="button"
        onclick={() => (onlyNew = !onlyNew)}
        class="px-2 py-1 rounded-full border transition-colors {onlyNew ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-gray-600 border-gray-200 hover:border-gray-400'}"
      >new</button>
      <button
        type="button"
        onclick={() => (onlyReasoning = !onlyReasoning)}
        class="px-2 py-1 rounded-full border transition-colors {onlyReasoning ? 'bg-purple-600 text-white border-purple-600' : 'bg-white text-gray-600 border-gray-200 hover:border-gray-400'}"
      >reasoning</button>
      <button
        type="button"
        onclick={() => (onlyOpenWeights = !onlyOpenWeights)}
        class="px-2 py-1 rounded-full border transition-colors {onlyOpenWeights ? 'bg-amber-600 text-white border-amber-600' : 'bg-white text-gray-600 border-gray-200 hover:border-gray-400'}"
      >open weights</button>
      <button
        type="button"
        onclick={() => (onlyZdr = !onlyZdr)}
        class="px-2 py-1 rounded-full border transition-colors {onlyZdr ? 'bg-teal-600 text-white border-teal-600' : 'bg-white text-gray-600 border-gray-200 hover:border-gray-400'}"
      >ZDR</button>
      <button
        type="button"
        onclick={() => (onlyCheap = !onlyCheap)}
        class="px-2 py-1 rounded-full border transition-colors {onlyCheap ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-600 border-gray-200 hover:border-gray-400'}"
      >cheap (&lt;$1/M)</button>
      <button
        type="button"
        onclick={() => (onlyMedia = !onlyMedia)}
        class="px-2 py-1 rounded-full border transition-colors {onlyMedia ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-600 border-gray-200 hover:border-gray-400'}"
      >multimodal/media</button>
    </div>
  </div>

  <!-- Main Two-Pane Workspace -->
  <div class="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-4 items-start">
    <!-- Left: Scrollable Model List (jaldi-style dense rows) -->
    <div class="border border-gray-200 rounded-lg bg-white overflow-hidden">
      <div class="px-3 py-2 border-b border-gray-100 bg-gray-50 flex items-center justify-between text-[11px] font-mono text-gray-500">
        <span>{filteredModels.length} matching</span>
        <span>↑↓ to browse</span>
      </div>

      {#if loading}
        <div class="p-6 text-center text-sm text-gray-400 animate-pulse">Loading live catalogues…</div>
      {:else if filteredModels.length === 0}
        <div class="p-6 text-center text-sm text-gray-400">No models match those filters.</div>
      {:else}
        <div class="max-h-[70vh] overflow-y-auto divide-y divide-gray-100">
          {#each filteredModels.slice(0, 200) as m (m.id)}
            {@const isSel = selectedModel?.id === m.id}
            {@const isDimmed = supersededIds.has(m.id)}
            {@const isNew = isNewRelease(m.releasedMs)}
            <button
              type="button"
              onclick={() => selectModel(m)}
              class="w-full text-left px-3 py-2.5 transition-colors flex flex-col gap-0.5
                {isSel ? 'bg-indigo-50/80 border-l-2 border-l-indigo-600' : 'hover:bg-gray-50'}"
            >
              <div class="flex items-baseline justify-between gap-2">
                <div class="min-w-0 flex items-center gap-1.5">
                  <span class="text-sm font-semibold truncate {isDimmed ? 'text-gray-400' : 'text-gray-900'}">
                    {m.name}
                  </span>
                  {#if isNew}
                    <span class="px-1.5 py-0.2 rounded text-[10px] font-mono font-semibold bg-emerald-100 text-emerald-800 shrink-0">new</span>
                  {/if}
                </div>
                <span class="text-[11px] font-mono text-gray-500 tabular-nums shrink-0">
                  {formatInOut(m.price)}{m.contextWindow ? ` · ${formatContext(m.contextWindow)}` : ""}
                </span>
              </div>

              <div class="flex items-center justify-between gap-2 text-[11px] text-gray-400">
                <span class="truncate">
                  {m.owner}
                  {#if m.type !== "language"} · {m.type}{/if}
                  {#if m.releasedMs} · {formatReleaseAge(m.releasedMs)}{/if}
                </span>
                <span class="flex items-center gap-1 shrink-0 font-mono text-[10px]">
                  {#if m.reasoning}<span class="text-purple-500">R</span>{/if}
                  {#if m.isOpenWeight}<span class="text-amber-600">OW</span>{/if}
                  {#if m.zdr === "all" || m.zdr === "some"}<span class="text-teal-600">ZDR</span>{/if}
                </span>
              </div>
            </button>
          {/each}
          {#if filteredModels.length > 200}
            <div class="px-3 py-2 text-center text-xs text-gray-400">
              Showing first 200 of {filteredModels.length} — type to narrow down
            </div>
          {/if}
        </div>
      {/if}
    </div>

    <!-- Right: jaldi-inspired Model Detail Card -->
    <div class="border border-gray-200 rounded-lg bg-white p-5 space-y-5 min-w-0">
      {#if !selectedModel}
        <p class="text-sm text-gray-400 py-12 text-center">Select a model to inspect live providers, call cost, and Hacker News threads.</p>
      {:else}
        <!-- Overview Header -->
        <div class="space-y-2 border-b border-gray-100 pb-4">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <h2 class="text-xl sm:text-2xl font-extrabold text-gray-900">{selectedModel.name}</h2>
                {#if isNewRelease(selectedModel.releasedMs)}
                  <span class="px-1.5 py-0.5 rounded text-[11px] font-mono font-semibold bg-emerald-100 text-emerald-800">new</span>
                {/if}
                {#if selectedModel.isOpenWeight}
                  <span class="px-1.5 py-0.5 rounded text-[11px] font-mono bg-amber-50 text-amber-800 border border-amber-200">open weights</span>
                {/if}
              </div>

              <div class="flex flex-wrap items-center gap-2 mt-1">
                <code class="text-xs font-mono text-gray-500 bg-gray-100 px-2 py-0.5 rounded select-all">{selectedModel.id}</code>
                <button
                  type="button"
                  onclick={() => copy(selectedModel.id, "id")}
                  class="text-xs text-gray-500 hover:text-gray-900 underline"
                >{copiedKind === "id" ? "✓ copied" : "copy id"}</button>
                <span class="text-gray-300">·</span>
                <button
                  type="button"
                  onclick={() =>
                    copy(
                      buildMarkdownSummary(selectedModel, rankedEndpoints, hnThreads, callInK * 1000, callOutK * 1000),
                      "summary",
                    )}
                  class="text-xs text-gray-500 hover:text-gray-900 underline"
                >{copiedKind === "summary" ? "✓ markdown copied" : "copy summary"}</button>
              </div>
            </div>

            <!-- External links -->
            <div class="flex flex-wrap items-center gap-1.5 text-xs">
              {#if selectedModel.vercelId}
                <a
                  href={`https://vercel.com/ai-gateway/models/${selectedModel.vercelId.split("/").pop()}`}
                  target="_blank"
                  rel="noopener"
                  class="px-2 py-1 rounded border border-gray-200 text-gray-600 hover:bg-gray-50"
                >Vercel ↗</a>
              {/if}
              {#if selectedModel.openrouterId}
                <a
                  href={`https://openrouter.ai/${selectedModel.openrouterId}`}
                  target="_blank"
                  rel="noopener"
                  class="px-2 py-1 rounded border border-gray-200 text-gray-600 hover:bg-gray-50"
                >OpenRouter ↗</a>
              {/if}
              {#if selectedModel.huggingFaceId}
                <a
                  href={`https://huggingface.co/${selectedModel.huggingFaceId}`}
                  target="_blank"
                  rel="noopener"
                  class="px-2 py-1 rounded border border-gray-200 text-gray-600 hover:bg-gray-50"
                >HF ↗</a>
              {/if}
              <a
                href={artificialAnalysisUrl(selectedModel.id)}
                target="_blank"
                rel="noopener"
                class="px-2 py-1 rounded border border-gray-200 text-gray-600 hover:bg-gray-50"
              >Artificial Analysis ↗</a>
            </div>
          </div>

          {#if selectedModel.description}
            <p class="text-sm text-gray-600 leading-relaxed">{selectedModel.description}</p>
          {/if}

          {#if newerModel}
            <div class="pt-1">
              <button
                type="button"
                onclick={() => selectModel(newerModel)}
                class="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-900 hover:bg-amber-100 transition-colors"
              >
                <span>↑ Newer in this line:</span>
                <span class="font-mono font-semibold">{newerModel.id}</span>
                {#if newerModel.releasedMs}
                  <span class="text-amber-700">· {formatExactDate(newerModel.releasedMs)}</span>
                {/if}
              </button>
            </div>
          {/if}
        </div>

        <!-- Hero Metric Tiles (jaldi layout: call cost leads!) -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div class="p-3 rounded-lg bg-gray-50 border border-gray-200">
            <div class="text-2xl font-extrabold font-mono text-gray-900 tabular-nums">
              {formatCallCost(effectiveCallUsd)}
            </div>
            <div class="text-[11px] text-gray-500 mt-0.5">
              {callInK}K-in, {callOutK}K-out call{cheapestEndpoint ? ` · ${cheapestEndpoint.name}` : " · list"}
            </div>
          </div>

          <div class="p-3 rounded-lg bg-gray-50 border border-gray-200">
            <div class="text-lg font-bold font-mono text-gray-900 tabular-nums">
              {formatInOut(effectivePrice)}
            </div>
            <div class="text-[11px] text-gray-500 mt-0.5">
              in / out per M
              {#if effectivePrice?.cacheRead}
                · cache {formatPerMillion(effectivePrice.cacheRead)}
              {/if}
            </div>
          </div>

          <div class="p-3 rounded-lg bg-gray-50 border border-gray-200">
            <div class="text-lg font-bold font-mono text-gray-900 tabular-nums">
              {fastestEndpoint?.tokensPerSecond ? `${Math.round(fastestEndpoint.tokensPerSecond)} tok/s` : endpointsLoading ? "…" : "–"}
            </div>
            <div class="text-[11px] text-gray-500 mt-0.5">
              {fastestEndpoint ? `fastest · ${fastestEndpoint.name}` : "1h p50 speed"}
            </div>
          </div>

          <div class="p-3 rounded-lg bg-gray-50 border border-gray-200">
            <div class="text-lg font-bold font-mono text-gray-900 tabular-nums">
              {bestLatencyMs !== null ? formatLatency(bestLatencyMs) : endpointsLoading ? "…" : "–"}
            </div>
            <div class="text-[11px] text-gray-500 mt-0.5">first token, best</div>
          </div>
        </div>

        <!-- Second row of facts -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div>
            <div class="font-bold font-mono text-sm text-gray-900">{formatContext(selectedModel.contextWindow)}</div>
            <div class="text-gray-500">
              context{selectedModel.maxTokens ? ` · ${formatContext(selectedModel.maxTokens)} max out` : ""}
            </div>
          </div>

          <div>
            <div class="font-bold font-mono text-sm text-gray-900">{formatExactDate(selectedModel.releasedMs)}</div>
            <div class="text-gray-500">
              released{selectedModel.knowledgeCutoff ? ` · cutoff ${selectedModel.knowledgeCutoff}` : ""}
            </div>
          </div>

          <div>
            <div class="font-bold font-mono text-sm text-gray-900">
              {rankedEndpoints.length > 0 ? rankedEndpoints.length : endpointsLoading ? "…" : "–"}
            </div>
            <div class="text-gray-500">
              {rankedEndpoints.length === 1 ? "provider" : "providers"}
              {#if rankedEndpoints.length > 0}
                · {zdrCount} ZDR{cnCount > 0 ? ` · ${cnCount} CN` : ""}
              {/if}
            </div>
          </div>

          <div>
            <div class="font-semibold text-sm text-gray-900 truncate">
              {selectedModel.inputModalities.join(", ")} → {selectedModel.outputModalities.join(", ")}
            </div>
            <div class="text-gray-500">
              {#if selectedModel.reasoningEfforts.length > 0}
                reasoning: {selectedModel.reasoningEfforts[0]}–{selectedModel.reasoningEfforts[selectedModel.reasoningEfforts.length - 1]}
              {:else if selectedModel.reasoning}
                reasoning model
              {:else}
                {selectedModel.supportsTools ? "tool calling" : selectedModel.type}
              {/if}
            </div>
          </div>
        </div>

        <!-- Compact Call & Monthly Budget Simulator (handy for khalido.dev estimates) -->
        <div class="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-indigo-50/50 border border-indigo-100 text-xs">
          <div class="flex flex-wrap items-center gap-3">
            <span class="font-semibold text-indigo-900">Call estimator:</span>
            <label class="inline-flex items-center gap-1 text-gray-600">
              <span>In</span>
              <input type="number" min="0" max="1000" step="1" bind:value={callInK} class="w-14 px-1.5 py-0.5 rounded border border-indigo-200 bg-white font-mono text-gray-900" />
              <span>K</span>
            </label>
            <label class="inline-flex items-center gap-1 text-gray-600">
              <span>Out</span>
              <input type="number" min="0" max="200" step="1" bind:value={callOutK} class="w-14 px-1.5 py-0.5 rounded border border-indigo-200 bg-white font-mono text-gray-900" />
              <span>K</span>
            </label>
            <label class="inline-flex items-center gap-1 text-gray-600">
              <span>Calls/day</span>
              <input type="number" min="1" max="1000000" step="10" bind:value={callsPerDay} class="w-20 px-1.5 py-0.5 rounded border border-indigo-200 bg-white font-mono text-gray-900" />
            </label>
          </div>
          <div class="font-mono text-indigo-900 font-semibold tabular-nums">
            ≈ {formatMoney(monthlyUsd)} / month
            {#if effectiveCallUsd !== null}
              <span class="text-indigo-500 font-normal">({formatMoney(effectiveCallUsd * callsPerDay)}/day)</span>
            {/if}
          </div>
        </div>

        <!-- Live Providers Table (ranked cheapest call first, fastest on tie) -->
        <div class="space-y-2">
          <div class="flex items-baseline justify-between gap-2">
            <h3 class="text-xs font-semibold uppercase tracking-wide text-gray-500">
              Live Providers
              {#if rankedEndpoints.length > 0}
                <span class="font-normal normal-case text-gray-400 ml-1">(cheapest call first, live p50 tok/s &amp; TTFT)</span>
              {/if}
            </h3>
            {#if rankedEndpoints.length > 5}
              <button
                type="button"
                onclick={() => (showAllProviders = !showAllProviders)}
                class="text-xs text-indigo-600 hover:underline"
              >
                {showAllProviders ? "show top 5" : `show all ${rankedEndpoints.length}`}
              </button>
            {/if}
          </div>

          {#if endpointsLoading}
            <p class="text-xs text-gray-400 animate-pulse py-2">Reading live providers from Vercel AI Gateway &amp; OpenRouter…</p>
          {:else if rankedEndpoints.length === 0}
            <p class="text-xs text-gray-400 py-2">No live provider endpoints reported for this model.</p>
          {:else}
            <div class="overflow-x-auto border border-gray-200 rounded-md">
              <table class="w-full text-xs border-collapse font-mono tabular-nums">
                <thead>
                  <tr class="bg-gray-50 border-b border-gray-200 text-gray-500 font-sans text-[11px]">
                    <th class="text-left px-2.5 py-1.5 font-medium">Provider</th>
                    <th class="text-left px-2 py-1.5 font-medium">Via</th>
                    <th class="text-right px-2 py-1.5 font-medium">In / Out per M</th>
                    <th class="text-right px-2 py-1.5 font-medium">A call</th>
                    <th class="text-right px-2 py-1.5 font-medium">tok/s</th>
                    <th class="w-16 px-1 py-1.5"></th>
                    <th class="text-right px-2 py-1.5 font-medium">TTFT</th>
                    <th class="text-left px-2.5 py-1.5 font-medium">Flags</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-100">
                  {#each visibleEndpoints as ep, idx (`${ep.source}-${ep.name}-${ep.quantization}-${idx}`)}
                    {@const epCall = callCostUsd(ep.price, callInK * 1000, callOutK * 1000)}
                    {@const barFrac = topSpeed > 0 && ep.tokensPerSecond ? Math.min(1, ep.tokensPerSecond / topSpeed) : 0}
                    <tr class="hover:bg-gray-50/70">
                      <td class="px-2.5 py-1.5 font-sans font-medium text-gray-900 whitespace-nowrap">{ep.name}</td>
                      <td class="px-2 py-1.5 text-[10px] text-gray-400">{ep.source === "vercel" ? "Vercel" : "OR"}</td>
                      <td class="px-2 py-1.5 text-right text-gray-600 whitespace-nowrap">{formatInOut(ep.price)}</td>
                      <td class="px-2 py-1.5 text-right font-semibold text-gray-900 whitespace-nowrap">{formatCallCost(epCall)}</td>
                      <td class="px-2 py-1.5 text-right text-gray-700 whitespace-nowrap">
                        {ep.tokensPerSecond ? Math.round(ep.tokensPerSecond) : "–"}
                      </td>
                      <td class="px-1 py-1.5">
                        {#if barFrac > 0}
                          <div class="h-1.5 w-14 bg-gray-100 rounded-full overflow-hidden">
                            <div class="h-full bg-indigo-500 rounded-full" style="width: {Math.max(8, Math.round(barFrac * 100))}%"></div>
                          </div>
                        {/if}
                      </td>
                      <td class="px-2 py-1.5 text-right text-gray-600 whitespace-nowrap">{formatLatency(ep.latencyMs)}</td>
                      <td class="px-2.5 py-1.5 whitespace-nowrap">
                        <span class="inline-flex items-center gap-1 text-[10px]">
                          {#if ep.hasZdr}<span class="px-1 rounded bg-teal-50 text-teal-700">ZDR</span>{/if}
                          {#if ep.country === "CN"}<span class="px-1 rounded bg-amber-50 text-amber-800">CN</span>{/if}
                          {#if ep.quantization}<span class="px-1 rounded bg-gray-100 text-gray-600">{ep.quantization}</span>{/if}
                        </span>
                      </td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          {/if}
        </div>

        <!-- Hacker News Discussion (jaldi-style) -->
        <div class="space-y-2.5 border-t border-gray-100 pt-4">
          <h3 class="text-xs font-semibold uppercase tracking-wide text-gray-500">What Hacker News Said</h3>

          {#if hnLoading}
            <p class="text-xs text-gray-400 animate-pulse">Searching Hacker News…</p>
          {:else if hnThreads.length === 0}
            <p class="text-xs text-gray-400">No major HN threads (&gt;25 pts) found for this model name.</p>
          {:else}
            <div class="space-y-1.5">
              {#each hnThreads as t (t.id)}
                <a
                  href={t.url}
                  target="_blank"
                  rel="noopener"
                  class="flex items-baseline justify-between gap-3 text-sm hover:text-indigo-700 group"
                >
                  <span class="font-medium text-gray-800 group-hover:underline truncate">{t.title}</span>
                  <span class="text-xs font-mono text-gray-400 shrink-0">{t.points} pts · {t.comments} cmt</span>
                </a>
              {/each}
            </div>

            {#if hnComments.length > 0}
              <div class="space-y-2 pt-1">
                {#each hnComments as c (c.id)}
                  <a
                    href={c.url}
                    target="_blank"
                    rel="noopener"
                    class="block p-2.5 rounded-md bg-gray-50 border border-gray-100 hover:border-gray-300 transition-colors"
                  >
                    <p class="text-xs text-gray-700 leading-relaxed line-clamp-3">{c.text}</p>
                    <p class="text-[11px] font-mono text-gray-400 mt-1">
                      {c.author}{c.replies > 0 ? ` · ${c.replies} replies` : ""} ↗
                    </p>
                  </a>
                {/each}
              </div>
            {/if}
          {/if}
        </div>
      {/if}
    </div>
  </div>
</div>
