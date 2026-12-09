import type { Component } from 'svelte';

export interface Heading {
	depth: number;
	slug: string;
	text: string;
}

export interface MarkdownHtmlSegment {
	type: 'html';
	html: string;
}

export interface MarkdownEmbedSegment {
	type: 'embed';
	name: string;
	props: Record<string, unknown>;
}

export type MarkdownSegment = MarkdownHtmlSegment | MarkdownEmbedSegment;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnySvelteComponent = Component<any>;
export type EmbedLoader = () => Promise<{ default: AnySvelteComponent }>;
