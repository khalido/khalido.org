export const SITE_URL = 'https://khalido.org';

export function normalizeTag(tag: string): string {
	return tag
		.trim()
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9-]+/g, '-')
		.replace(/-+/g, '-')
		.replace(/^-|-$/g, '');
}

export function hostnameLabel(url: string): string {
	try {
		return new URL(url).hostname.replace(/^www\./, '');
	} catch {
		return url;
	}
}

export function decodeHtmlEntities(s: string): string {
	return s
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&amp;/g, '&')
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&#x27;/g, "'")
		.replace(/&nbsp;/g, ' ');
}

export function firstSentence(text: string, maxLen = 78): string {
	const clean = text.replace(/\s+/g, ' ').trim();
	if (!clean) return '';
	const re = /[.!?](?:\s|$)/g;
	let m: RegExpExecArray | null;
	let candidate = clean;
	while ((m = re.exec(clean)) !== null) {
		if (m.index < 12) continue;
		const before = clean.slice(Math.max(0, m.index - 4), m.index + 1);
		if (/(?:^|\s)(?:e\.g\.|i\.e\.|dr\.|mr\.|ms\.|mrs\.|vs\.|no\.|st\.|etc\.)$/i.test(before)) {
			continue;
		}
		candidate = clean.slice(0, m.index + 1).trim();
		break;
	}
	if (candidate.length <= maxLen) return candidate;
	const sliced = candidate.slice(0, maxLen - 1);
	const cut = sliced.lastIndexOf(' ');
	const trimmed = cut > Math.floor(maxLen * 0.5) ? sliced.slice(0, cut) : sliced;
	return trimmed.replace(/[,;:.!?—–\-\s]+$/, '') + '…';
}
