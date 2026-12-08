<script lang="ts">
  let text = $state("");
  let copied = $state(false);

  const trimmed = $derived(text.trim());
  const words = $derived(trimmed ? trimmed.split(/\s+/).length : 0);
  const chars = $derived(text.length);
  const charsNoSpaces = $derived(text.replace(/\s/g, "").length);
  const sentences = $derived(
    trimmed ? trimmed.split(/[.!?]+(?:\s|$)/).filter((s) => s.trim().length > 0).length : 0,
  );
  const paragraphs = $derived(
    trimmed ? trimmed.split(/\n\s*\n/).filter((p) => p.trim().length > 0).length : 0,
  );
  const readingMinutes = $derived(words > 0 ? Math.max(1, Math.ceil(words / 220)) : 0);
  const approxTokens = $derived(chars > 0 ? Math.ceil(chars / 4) : 0);

  function copy() {
    if (!text) return;
    navigator.clipboard.writeText(text);
    copied = true;
    setTimeout(() => (copied = false), 1400);
  }
</script>

<div class="space-y-4 max-w-2xl">
  <textarea
    bind:value={text}
    class="w-full h-56 p-3 border border-gray-300 rounded-md text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
    placeholder="Paste or type text here..."
  ></textarea>

  <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
    <div class="p-3 bg-gray-50 border border-gray-200 rounded-md">
      <p class="text-xs text-gray-500">Words</p>
      <p class="text-2xl font-bold font-mono text-gray-900 tabular-nums">{words.toLocaleString()}</p>
    </div>
    <div class="p-3 bg-gray-50 border border-gray-200 rounded-md">
      <p class="text-xs text-gray-500">Characters</p>
      <p class="text-2xl font-bold font-mono text-gray-900 tabular-nums">{chars.toLocaleString()}</p>
      <p class="text-[11px] text-gray-400 font-mono">{charsNoSpaces.toLocaleString()} no spaces</p>
    </div>
    <div class="p-3 bg-gray-50 border border-gray-200 rounded-md">
      <p class="text-xs text-gray-500">Structure</p>
      <p class="text-lg font-bold font-mono text-gray-900 tabular-nums">
        {sentences} <span class="text-xs font-normal text-gray-500">sent</span> · {paragraphs} <span class="text-xs font-normal text-gray-500">para</span>
      </p>
    </div>
    <div class="p-3 bg-gray-50 border border-gray-200 rounded-md">
      <p class="text-xs text-gray-500">Read / LLM</p>
      <p class="text-lg font-bold font-mono text-gray-900 tabular-nums">
        {readingMinutes > 0 ? `${readingMinutes}m` : "0m"} <span class="text-xs font-normal text-gray-500">read</span>
      </p>
      <p class="text-[11px] text-gray-400 font-mono">~{approxTokens.toLocaleString()} tokens</p>
    </div>
  </div>

  {#if text}
    <div class="flex items-center gap-2 text-xs">
      <button
        type="button"
        onclick={copy}
        class="px-3 py-1.5 rounded border border-gray-300 text-gray-700 hover:bg-gray-50"
      >{copied ? "✓ Copied" : "Copy text"}</button>
      <button
        type="button"
        onclick={() => (text = "")}
        class="px-3 py-1.5 rounded text-gray-400 hover:text-red-600"
      >Clear</button>
    </div>
  {/if}
</div>
