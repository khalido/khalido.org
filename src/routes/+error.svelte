<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
</script>

<svelte:head>
	<title>{page.status} — khalido.org</title>
</svelte:head>

<div class="py-12">
	<h1 class="text-3xl font-bold text-stone-900">{page.status}</h1>
	<p class="mt-2 text-sm text-stone-600">{page.error?.message ?? 'Page not found'}</p>
	<a href={resolve('/')} class="mt-4 inline-block text-sm text-stone-900 underline">Back home</a>
</div>
