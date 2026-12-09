<!--
	Copy-in wrapper for svelte-streamdown (from the svelte skill,
	references/streamdown/). Route every <Streamdown> through it and keep the
	`@source` line for the package in the app's CSS. Other Streamdown props pass
	through; these fixes win.

	Each fix covers a 5.0.0 default that mangles business text or lets the
	model's text make a request (found 2026-10-21):
	- maths: the `$…$` tokenizer can't be switched off, so "$12k; margin
	  $(3k)" lost both `$` and the markdown between them, and "~$300k" turned
	  subscript. Single `$` and `~` are escaped outside code and URLs (display only),
	  and the math, sub, sup and description-list snippets print the source.
	  KaTeX renders only `$$`, `\(` and `\[`, and only with `maths` plus
	  `components={{ math: Math }}`;
	- the streaming repair appended a `$` to finished text, so it runs only
	  while `streaming`;
	- links starting `//`, `/\` or `/<tab>/` passed as in-app: a path stays in
	  the tab only if a browser would keep it on this origin; http(s), mailto
	  and tel open in a new tab;
	  anything else is its label;
	Images: in-app and https images draw (wanted: "show me the chart");
	`data:` and `javascript:` don't. A drawn remote image can carry data out
	in its URL with no click, so an app whose agent reads confidential data
	passes `remoteImages={false}`: only `/path` images draw, others become a
	link, "alt · host".

	RE-CHECK ON EVERY svelte-streamdown UPGRADE: read its CHANGELOG and drop any
	fix the library now makes itself (upstream issue:
	https://github.com/beynar/svelte-streamdown/issues/41).
-->
<script module lang="ts">
	/** A single `$` or `~` → `\$` / `\~` outside code, so no amount opens maths
	 *  and no `~$300k` turns subscript. `$$` and `~~strike~~` are left. */
	export const escapeStrays = (src: string) =>
		src
			.split(
				/(```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)|`[^`\n]*`|<[a-z][\w+.-]*:[^\s>]*>|\b(?:https?:\/\/|www\.)[^\s<]+)/gi
			)
			.map((part, i) =>
				i % 2 ? part : part.replace(/(?<![\\$])\$(?!\$)|(?<![\\~])~(?!~)/g, '\\$&')
			)
			.join('');

	/** What a raw-source snippet prints: the source as it was written. */
	const asWritten = (raw: string) => raw.replace(/\\([$~])/g, '$1');

	/** An in-app path: starts with `/` and, parsed as a browser would (dropping
	 *  tabs and newlines, reading `\` as `/`), stays on this origin. */
	const HERE = 'http://here.invalid';
	export const isInAppPath = (href: string) =>
		href.startsWith('/') && URL.parse(href, HERE)?.origin === HERE;
	const isOutside = (href: string) => /^(https?:|mailto:|tel:)/i.test(href);
	const hostOf = (href: string) => URL.parse(href)?.host ?? '';
</script>

<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import { Streamdown } from 'svelte-streamdown';

	type Props = Omit<ComponentProps<typeof Streamdown>, 'content'> & {
		content: string;
		/** True only while this text is still arriving. */
		streaming?: boolean;
		/** Render `$$`, `\(` and `\[` with the Math component you pass in `components`. */
		maths?: boolean;
		/** Draw images from other sites. Off: they become a link, fetched only on click. */
		remoteImages?: boolean;
	};
	let { content, streaming = false, maths = false, remoteImages = true, ...rest }: Props = $props();

	const linkClass =
		'font-medium text-primary underline underline-offset-2 wrap-anywhere hover:text-primary/80';
</script>

{#snippet asSource({ token }: { token: { raw: string } })}{asWritten(token.raw)}{/snippet}

{#snippet imageAsLink({ token }: { token: { href: string; text: string } })}
	{#if isInAppPath(token.href)}
		<img src={token.href} alt={token.text} class="my-2 max-w-full rounded-md border" />
	{:else if /^https?:/i.test(token.href)}
		<a href={token.href} class={linkClass} target="_blank" rel="noopener noreferrer"
			>{token.text || 'image'} · {hostOf(token.href)}</a
		>
	{:else}
		<span class="text-muted-foreground">{token.text}</span>
	{/if}
{/snippet}

<Streamdown
	baseTheme="shadcn"
	{...rest}
	content={escapeStrays(content)}
	parseIncompleteMarkdown={streaming}
	math={maths ? undefined : asSource}
	sub={asSource}
	sup={asSource}
	image={remoteImages ? undefined : imageAsLink}
	allowedImagePrefixes={remoteImages ? undefined : ['*']}
>
	{#snippet link({ token, children })}
		{#if isInAppPath(token.href)}
			<a href={token.href} class={linkClass}>{@render children()}</a>
		{:else if isOutside(token.href)}
			<a href={token.href} class={linkClass} target="_blank" rel="noopener noreferrer"
				>{@render children()}</a
			>
		{:else}
			<span>{@render children()}</span>
		{/if}
	{/snippet}
	{#snippet descriptionList({ token })}<p class="my-2">{asWritten(token.raw)}</p>{/snippet}
</Streamdown>
