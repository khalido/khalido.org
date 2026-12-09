export {
	defineCollection,
	type BaseDocument,
	type Collection,
	type CollectionDocument,
	type CollectionOptions
} from './collection.ts';

export {
	estimateReadingTime,
	isoDateSchema,
	normalizeSlug,
	splitFrontmatter,
	stripMarkdownExcerpt,
	type SplitFrontmatterResult
} from './frontmatter.ts';

export type { Heading, MarkdownEmbedSegment, MarkdownHtmlSegment, MarkdownSegment } from './types.ts';
