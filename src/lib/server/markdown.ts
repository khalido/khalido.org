import { createMarkdownRenderer, type RenderedMarkdown } from '#lib/content-kit/markdown.ts';
import type { Heading, MarkdownSegment } from '#lib/content-kit/types.ts';

export type { Heading, MarkdownSegment, RenderedMarkdown };

export const renderMarkdown = createMarkdownRenderer({
	softBreaks: true,
	aiBlocks: true,
	theme: 'github-light',
	runnableCodeBlocks: true
});
