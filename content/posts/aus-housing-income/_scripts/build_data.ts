/**
 * Offline data pipeline for `content/posts/aus-housing-income/`.
 *
 * Fetches live quarterly OECD Analytical House Prices (Price-to-Income index, HPI_YDH,
 * 2015 = 100, 1970–2026) and combines with verified 2026 Australian household income
 * percentiles (Grattan Institute May 2026 / HILDA), Cotality HVI (Nov 2026),
 * ABS Total Value of Dwellings (Sep Qtr 2026), and Demographia 2026 Median Multiples.
 *
 * Run locally whenever refreshing data:
 *   node --experimental-strip-types content/posts/aus-housing-income/_scripts/build_data.ts
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_PATH = path.resolve(__dirname, '..', 'data.json');

const OECD_URL =
	'https://sdmx.oecd.org/public/rest/data/OECD.ECO.MPD,DSD_AN_HOUSE_PRICES@DF_HOUSE_PRICES,1.0/AUS+USA+GBR+CAN+NZL+JPN+DEU.Q.HPI_YDH.?startPeriod=1970-Q1&dimensionAtObservation=AllDimensions';

interface QuarterPoint {
	period: string; // e.g. "2026-Q3"
	date: string; // e.g. "2026-07-01"
	index: number; // OECD HPI_YDH (2015 = 100)
	impliedMultiple?: number; // Australia: anchored to Demographia 2026 (Q3 2025 = 9.9x)
}

function quarterToIso(q: string): string {
	const [year, qPart] = q.split('-Q');
	const month = String((Number(qPart) - 1) * 3 + 1).padStart(2, '0');
	return `${year}-${month}-01`;
}

async function fetchOecdPriceToIncome(): Promise<Record<string, QuarterPoint[]>> {
	let text = '';
	for (let attempt = 1; attempt <= 3; attempt++) {
		const res = await fetch(OECD_URL, {
			headers: { Accept: 'text/csv', 'User-Agent': 'khalido.org-data-script/1.0' }
		});
		if (res.ok) {
			text = await res.text();
			break;
		}
		if (attempt === 3) throw new Error(`OECD HTTP ${res.status}`);
		await new Promise((r) => setTimeout(r, 1500 * attempt));
	}
	const lines = text.trim().split('\n');
	const header = lines[0].split(',');
	const iArea = header.indexOf('REF_AREA');
	const iPeriod = header.indexOf('TIME_PERIOD');
	const iVal = header.indexOf('OBS_VALUE');

	const byCountry: Record<string, QuarterPoint[]> = {};
	for (let i = 1; i < lines.length; i++) {
		const cols = lines[i].split(',');
		const area = cols[iArea];
		const period = cols[iPeriod];
		const val = Number(cols[iVal]);
		if (!area || !period || !Number.isFinite(val)) continue;
		(byCountry[area] ??= []).push({
			period,
			date: quarterToIso(period),
			index: Number(val.toFixed(2))
		});
	}

	for (const arr of Object.values(byCountry)) {
		arr.sort((a, b) => a.period.localeCompare(b.period));
	}
	return byCountry;
}

async function main() {
	console.log('Fetching OECD Analytical House Prices (HPI_YDH, 1975–present)...');
	const oecd = await fetchOecdPriceToIncome();

	// Anchor Australia's OECD quarterly index to Demographia 2026 Edition (Q3 2025 = 9.9x Australia major markets)
	// and also compute an implied Sydney track anchored to Q3 2025 = 14.0x.
	const ausSeries = (oecd.AUS ?? []).filter((p) => p.period >= '1980-Q1');
	const anchorPt = ausSeries.find((p) => p.period === '2025-Q3');
	if (!anchorPt) throw new Error('Missing AUS 2025-Q3 anchor point in OECD response');

	const AUS_ANCHOR_MULTIPLE = 9.9;
	const SYD_ANCHOR_MULTIPLE = 14.0;

	const ausAnchored = ausSeries.map((p) => ({
		period: p.period,
		date: p.date,
		oecdIndex: p.index,
		ausMultiple: Number(((p.index / anchorPt.index) * AUS_ANCHOR_MULTIPLE).toFixed(2)),
		sydneyMultiple: Number(((p.index / anchorPt.index) * SYD_ANCHOR_MULTIPLE).toFixed(2))
	}));

	const ausPeak = ausAnchored.reduce((m, p) => (p.ausMultiple > m.ausMultiple ? p : m), ausAnchored[0]);
	const ausLatest = ausAnchored[ausAnchored.length - 1];

	// Find the most recent earlier quarter BEFORE the peak cycle where Australia's multiple was <= today's
	const peakIdx = ausAnchored.findIndex((p) => p.period === ausPeak.period);
	let equivalentPast: (typeof ausAnchored)[number] | null = null;
	for (let i = peakIdx - 1; i >= 0; i--) {
		if (ausAnchored[i].ausMultiple <= ausLatest.ausMultiple) {
			equivalentPast = ausAnchored[i];
			break;
		}
	}

	const dataset = {
		generatedAt: new Date().toISOString().slice(0, 10),
		sources: {
			oecd: {
				name: 'OECD Analytical House Prices (HPI_YDH, 2015=100)',
				url: 'https://sdmx.oecd.org/public/rest/data/OECD.ECO.MPD,DSD_AN_HOUSE_PRICES@DF_HOUSE_PRICES,1.0/',
				latestPeriod: ausLatest.period
			},
			grattan: {
				name: 'Grattan Institute 2026 Budget Cheat Sheet (May 2026, HILDA in 2026 AUD)',
				url: 'https://grattan.edu.au/news/what-do-australians-earn-and-own-grattan-institutes-2026-budget-cheat-sheet-has-the-answers/'
			},
			demographia: {
				name: 'Demographia International Housing Affordability (2026 Edition, Q3 2025 data)',
				url: 'https://www.fcpp.org/wp-content/uploads/Demographia2026.pdf'
			},
			cotality: {
				name: 'Cotality (formerly CoreLogic) Home Value Index (Nov 2026)',
				url: 'https://www.cotality.com/'
			},
			abs: {
				name: 'ABS Total Value of Dwellings (Sep Qtr 2026, rel. 1 Dec 2026)',
				url: 'https://www.abs.gov.au/statistics/economy/price-indexes-and-inflation/total-value-dwellings/latest-release'
			}
		},

		// Directly reported Grattan May 2026 (HILDA in 2026 AUD) household income percentiles.
		// Intermediate percentiles (25th, 75th) are clearly flagged as log-linearly interpolated.
		incomePercentiles: [
			{ p: 10, gross: 32000, disposable: 32000, reported: true },
			{ p: 20, gross: 53000, disposable: 51000, reported: true },
			{ p: 25, gross: 62000, disposable: 58000, reported: false },
			{ p: 50, gross: 127000, disposable: 106000, reported: true },
			{ p: 75, gross: 211000, disposable: 168000, reported: false },
			{ p: 80, gross: 233000, disposable: 183000, reported: true },
			{ p: 90, gross: 310000, disposable: 235000, reported: true },
			{ p: 95, gross: 387000, disposable: 292000, reported: true }
		],
		// ABS 2021 Census QuickStats: Greater Sydney median weekly household income ($2,077)
		// was 1.190x Australia median ($1,746).
		sydneyIncomeMultiplier: 1.19,

		// Verified Nov 2026 Cotality HVI medians + peak comparisons + clearly marked market tiers
		houseBenchmarks: [
			{
				id: 'melb-dwelling',
				label: 'Melbourne dwelling (median)',
				price: 767581,
				tier: 'verified',
				source: 'Cotality HVI Nov 2026'
			},
			{
				id: 'syd-unit',
				label: 'Sydney unit (median)',
				price: 850696,
				tier: 'verified',
				source: 'Cotality HVI Nov 2026'
			},
			{
				id: 'aus-dwelling',
				label: 'Australia dwelling (median)',
				price: 867834,
				tier: 'verified',
				source: 'Cotality HVI Nov 2026 (down 8.5% from Apr 2026 peak)'
			},
			{
				id: 'syd-dwelling',
				label: 'Sydney dwelling (median)',
				price: 1153298,
				tier: 'verified',
				source: 'Cotality HVI Nov 2026 (down 11.9% from Feb 2026 peak)'
			},
			{
				id: 'syd-house',
				label: 'Sydney house (median, Nov 2026)',
				price: 1403117,
				tier: 'verified',
				source: 'Cotality HVI Nov 2026 (down 13.6% from Feb 2026 peak)'
			},
			{
				id: 'syd-house-peak',
				label: 'Sydney house (Feb 2026 peak)',
				price: 1624500,
				tier: 'verified',
				source: 'Cotality HVI Feb 2026 peak'
			},
			{
				id: 'syd-upper-q',
				label: 'Sydney upper-quartile house (~75th)',
				price: 2100000,
				tier: 'illustrative',
				source: 'Illustrative 2026 market tier (exact quartiles paywalled)'
			},
			{
				id: 'syd-top-10',
				label: 'Sydney prestige house (~90th)',
				price: 3400000,
				tier: 'illustrative',
				source: 'Illustrative 2026 market tier (exact deciles paywalled)'
			}
		],

		// Demographia 2026 Edition (Q3 2025 data) — identical methodology (median house ÷ median gross household income)
		demographiaBenchmarks: [
			{ id: 'usa', label: 'United States', multiple: 4.5, kind: 'country' },
			{ id: 'aus-tx', label: 'Austin, TX', multiple: 4.6, kind: 'city' },
			{ id: 'gbr', label: 'United Kingdom', multiple: 5.2, kind: 'country' },
			{ id: 'can', label: 'Canada', multiple: 5.4, kind: 'country' },
			{ id: 'ny', label: 'New York', multiple: 7.5, kind: 'city' },
			{ id: 'nzl', label: 'New Zealand (Auckland)', multiple: 7.7, kind: 'country' },
			{ id: 'lon', label: 'London', multiple: 8.5, kind: 'city' },
			{ id: 'mel', label: 'Melbourne', multiple: 9.5, kind: 'aus-city' },
			{ id: 'aus', label: 'Australia (major markets)', multiple: 9.9, kind: 'aus-country' },
			{ id: 'van', label: 'Vancouver', multiple: 10.8, kind: 'city' },
			{ id: 'syd', label: 'Sydney', multiple: 14.0, kind: 'aus-city' },
			{ id: 'hk', label: 'Hong Kong', multiple: 14.1, kind: 'city' }
		],

		history: {
			anchorNote:
				'OECD quarterly Price-to-Income index (HPI_YDH, 1975–2026-Q3) scaled to Demographia 2026 Q3-2025 multiples (Australia = 9.9x, Sydney = 14.0x).',
			peak: ausPeak,
			latest: ausLatest,
			equivalentPast,
			australia: ausAnchored,
			oecdPeerIndices: Object.fromEntries(
				['AUS', 'USA', 'GBR', 'CAN', 'NZL', 'JPN', 'DEU'].map((code) => [
					code,
					(oecd[code] ?? []).filter((p) => p.period >= '1990-Q1')
				])
			)
		}
	};

	fs.writeFileSync(OUT_PATH, JSON.stringify(dataset, null, 2) + '\n');
	console.log(
		`Wrote ${OUT_PATH} (${(fs.statSync(OUT_PATH).size / 1024).toFixed(1)} KB). AUS peak: ${ausPeak.period} (${ausPeak.ausMultiple}x), latest: ${ausLatest.period} (${ausLatest.ausMultiple}x), matches past: ${equivalentPast?.period ?? 'n/a'} (${equivalentPast?.ausMultiple ?? 'n/a'}x)`
	);
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
