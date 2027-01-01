/**
 * Client-safe quantity parsing & kitchen-friendly formatting for recipe scaling.
 * Only operates on leading quantity tokens extracted at build time — never mutates prose or URLs.
 */

export interface QuantityRange {
	prefix: string; // e.g. "~"
	min: number;
	max?: number;
	isMetric: boolean;
}

const UNICODE_FRACTIONS: Record<string, number> = {
	'⅛': 1 / 8,
	'¼': 1 / 4,
	'⅓': 1 / 3,
	'⅜': 3 / 8,
	'½': 1 / 2,
	'⅝': 5 / 8,
	'⅔': 2 / 3,
	'¾': 3 / 4,
	'⅞': 7 / 8
};

const NICE_FRACTIONS: Array<[number, string]> = [
	[1 / 8, '⅛'],
	[1 / 4, '¼'],
	[1 / 3, '⅓'],
	[3 / 8, '⅜'],
	[1 / 2, '½'],
	[5 / 8, '⅝'],
	[2 / 3, '⅔'],
	[3 / 4, '¾'],
	[7 / 8, '⅞']
];

const METRIC_UNIT_RE = /^(?:\s*)(?:g|gm|gms|gram|grams|kg|ml|l|cm|mm)\b/i;

function parseNumberToken(token: string): number | null {
	const t = token.trim();
	if (!t) return null;

	// Mixed unicode fraction, e.g. "1½" or "1 ½"
	const mixedUni = t.match(/^(\d+)\s*([⅛¼⅓⅜½⅝⅔¾⅞])$/);
	if (mixedUni) {
		return Number(mixedUni[1]) + (UNICODE_FRACTIONS[mixedUni[2]] ?? 0);
	}
	if (UNICODE_FRACTIONS[t] !== undefined) {
		return UNICODE_FRACTIONS[t];
	}

	// Mixed ASCII fraction, e.g. "1 1/4"
	const mixed = t.match(/^(\d+)\s+(\d+)\/(\d+)$/);
	if (mixed) {
		const denom = Number(mixed[3]);
		return denom ? Number(mixed[1]) + Number(mixed[2]) / denom : null;
	}

	// Simple fraction, e.g. "1/4"
	const frac = t.match(/^(\d+)\/(\d+)$/);
	if (frac) {
		const denom = Number(frac[2]);
		return denom ? Number(frac[1]) / denom : null;
	}

	const num = Number(t);
	return Number.isFinite(num) && num > 0 ? num : null;
}

const SINGLE_QTY_SRC = '(?:\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+\\s*[⅛¼⅓⅜½⅝⅔¾⅞]|[⅛¼⅓⅜½⅝⅔¾⅞]|\\d+(?:\\.\\d+)?)';
const LEADING_QTY_RE = new RegExp(
	`^(~\\s*)?(${SINGLE_QTY_SRC})(?:(?:\\s*[-–]\\s*|\\s+to\\s+)(${SINGLE_QTY_SRC}))?(?=$|\\s|[a-zA-Z])`,
	'i'
);

/**
 * Parse a leading quantity (or range) at the very start of an ingredient text node.
 * Returns null if the line doesn't start with a numeric quantity (e.g. "coriander bunch").
 */
export function splitLeadingQuantity(
	leadingText: string
): { quantity: QuantityRange; rest: string } | null {
	const match = leadingText.match(LEADING_QTY_RE);
	if (!match) return null;

	const min = parseNumberToken(match[2]);
	if (min === null) return null;
	const max = match[3] ? (parseNumberToken(match[3]) ?? undefined) : undefined;
	const rest = leadingText.slice(match[0].length);
	const isMetric = METRIC_UNIT_RE.test(rest);

	return {
		quantity: {
			prefix: match[1] ? '~' : '',
			min,
			max,
			isMetric
		},
		rest
	};
}

function formatSingleAmount(value: number, isMetric: boolean): string {
	if (isMetric) {
		if (value >= 10) return String(Math.round(value));
		const rounded = Math.round(value * 10) / 10;
		return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
	}

	const whole = Math.floor(value + 1e-6);
	const frac = value - whole;

	if (frac < 0.04) {
		return String(Math.max(0, whole));
	}
	if (frac > 0.96) {
		return String(whole + 1);
	}

	let bestSym = '';
	let bestDiff = Infinity;
	for (const [f, sym] of NICE_FRACTIONS) {
		const diff = Math.abs(frac - f);
		if (diff < bestDiff) {
			bestDiff = diff;
			bestSym = sym;
		}
	}

	if (bestDiff <= 0.045) {
		return whole > 0 ? `${whole}${bestSym}` : bestSym;
	}

	const rounded = Math.round(value * 10) / 10;
	return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function formatScaledQuantity(qty: QuantityRange, scale: number): string {
	const minStr = formatSingleAmount(qty.min * scale, qty.isMetric);
	if (qty.max !== undefined) {
		const maxStr = formatSingleAmount(qty.max * scale, qty.isMetric);
		return `${qty.prefix}${minStr}–${maxStr}`;
	}
	return `${qty.prefix}${minStr}`;
}

export function formatScaledServings(raw: string, scale: number): string {
	const trimmed = raw.trim();
	const range = trimmed.match(/^(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)(.*)$/);
	if (range) {
		const lo = formatSingleAmount(Number(range[1]) * scale, false);
		const hi = formatSingleAmount(Number(range[2]) * scale, false);
		return `${lo}–${hi}${range[3]}`;
	}
	const single = trimmed.match(/^(\d+(?:\.\d+)?)(.*)$/);
	if (single) {
		return `${formatSingleAmount(Number(single[1]) * scale, false)}${single[2]}`;
	}
	return trimmed;
}
