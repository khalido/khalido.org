/**
 * Offline data pipeline for `content/posts/aus-housing-income/`.
 *
 * Fetches live official CSVs from three public statistical endpoints:
 *   1. OECD Analytical House Prices (Price-to-Income index, HPI_YDH, 2015=100, 1980–2026-Q3)
 *   2. Reserve Bank of Australia Table D2 (Lending & Credit Aggregates, 1990–2026-10)
 *   3. Harvard Growth Lab Dataverse (Atlas of Economic Complexity ECI rankings, 1995–2024)
 *
 * Combines with verified 2026 snapshots: Grattan Institute (May 2026 HILDA incomes),
 * Cotality HVI (Nov 2026), Demographia 2026 Median Multiples, ABS Total Value of Dwellings
 * (Sep Qtr 2026), ABS CABEE (FY2025–26), and ASBFEO / RBA SME finance stats.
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
const RBA_D2_URL = 'https://www.rba.gov.au/statistics/tables/csv/d2-data.csv';
const HARVARD_ECI_URL = 'https://dataverse.harvard.edu/api/access/datafile/13439575';
const BIS_CREDIT_URL =
	'https://stats.bis.org/api/v1/data/BIS,WS_TC,2.0/Q.AU+NZ+CA+GB+US+DE+JP+CH+XM.H+N+P.A.M.770.A?startPeriod=2024-Q1&format=csv';
const BIS_POLICY_RATES_URL =
	'https://stats.bis.org/api/v1/data/BIS,WS_CBPOL,1.0/M.AU+US+GB+CA+NZ+XM+JP?startPeriod=1990-01&format=csv';

interface QuarterPoint {
	period: string; // e.g. "2026-Q3"
	date: string; // e.g. "2026-07-01"
	index: number; // OECD HPI_YDH (2015 = 100)
	impliedMultiple?: number;
}

interface CreditPoint {
	date: string; // YYYY-MM-DD
	year: number;
	housingPct: number;
	ownerOccPct: number;
	investorPct: number;
	businessPct: number;
	personalPct: number;
	housingBn: number;
	businessBn: number;
	totalBn: number;
}

interface EciPeerRow {
	code: string;
	name: string;
	group: 'aus' | 'rich' | 'resource-peer' | 'neighbour';
	rank2024: number;
	rank1995: number | null;
	eci2024: number;
	rankSitc2024: number | null;
	series: { year: number; rank: number; eci: number }[];
}

async function fetchTextWithRetry(url: string, accept = 'text/csv'): Promise<string> {
	for (let attempt = 1; attempt <= 3; attempt++) {
		const res = await fetch(url, {
			headers: { Accept: accept, 'User-Agent': 'Mozilla/5.0 (compatible; khalido.org-data-script/1.0)' }
		});
		if (res.ok) return await res.text();
		if (attempt === 3) throw new Error(`HTTP ${res.status} fetching ${url}`);
		await new Promise((r) => setTimeout(r, 1500 * attempt));
	}
	throw new Error(`Failed fetching ${url}`);
}

/** Minimal RFC-4180 CSV line parser (handles quoted fields with commas). */
function parseCsvLine(line: string): string[] {
	const out: string[] = [];
	let cur = '';
	let inQ = false;
	for (let i = 0; i < line.length; i++) {
		const ch = line[i];
		if (inQ) {
			if (ch === '"' && line[i + 1] === '"') {
				cur += '"';
				i++;
			} else if (ch === '"') {
				inQ = false;
			} else {
				cur += ch;
			}
		} else if (ch === '"') {
			inQ = true;
		} else if (ch === ',') {
			out.push(cur);
			cur = '';
		} else {
			cur += ch;
		}
	}
	out.push(cur);
	return out;
}

function quarterToIso(q: string): string {
	const [year, qPart] = q.split('-Q');
	const month = String((Number(qPart) - 1) * 3 + 1).padStart(2, '0');
	return `${year}-${month}-01`;
}

async function fetchOecdPriceToIncome(): Promise<Record<string, QuarterPoint[]>> {
	const text = await fetchTextWithRetry(OECD_URL, 'text/csv');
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

async function fetchRbaCreditD2(): Promise<{
	publicationDate: string;
	latestDate: string;
	crossover: CreditPoint | null;
	peakHousing: CreditPoint;
	first: CreditPoint;
	latest: CreditPoint;
	series: CreditPoint[];
}> {
	const raw = (await fetchTextWithRetry(RBA_D2_URL, 'text/csv')).replace(/^\uFEFF/, '');
	const lines = raw.split(/\r?\n/);

	let pubDate = 'unknown';
	let seriesRowIdx = -1;
	for (let i = 0; i < Math.min(20, lines.length); i++) {
		const cols = parseCsvLine(lines[i]);
		if (cols[0] === 'Publication date' && cols[1]) pubDate = cols[1];
		if (cols[0] === 'Series ID') {
			seriesRowIdx = i;
			break;
		}
	}
	if (seriesRowIdx < 0) throw new Error('Could not locate Series ID row in RBA D2 CSV');

	const sids = parseCsvLine(lines[seriesRowIdx]);
	const idx = (id: string) => sids.indexOf(id);
	const iOO = idx('DLCACOHS');
	const iInv = idx('DLCACIHS');
	const iPers = idx('DLCACOPS');
	const iBusPre = idx('DLCACBS');
	const iBusPost = idx('DLCACSFBS');
	const iTotPre = idx('DLCACS');
	const iTotPost = idx('DLCACSFS');

	const monthly: CreditPoint[] = [];
	for (let i = seriesRowIdx + 1; i < lines.length; i++) {
		const line = lines[i].trim();
		if (!line) continue;
		const cols = parseCsvLine(line);
		const rawDate = cols[0];
		if (!rawDate || !rawDate.includes('/')) continue;
		const [dd, mm, yyyy] = rawDate.split('/');
		const year = Number(yyyy);
		if (year < 1990) continue;

		const oo = Number(cols[iOO]);
		const inv = Number(cols[iInv]);
		const pers = Number(cols[iPers] || 0);
		const bus = Number(cols[iBusPost] || cols[iBusPre]);
		const tot = Number(cols[iTotPost] || cols[iTotPre]);
		if (!Number.isFinite(oo) || !Number.isFinite(inv) || !Number.isFinite(bus) || !tot) continue;

		const housing = oo + inv;
		monthly.push({
			date: `${yyyy}-${mm}-${dd}`,
			year,
			housingPct: Number(((housing / tot) * 100).toFixed(1)),
			ownerOccPct: Number(((oo / tot) * 100).toFixed(1)),
			investorPct: Number(((inv / tot) * 100).toFixed(1)),
			businessPct: Number(((bus / tot) * 100).toFixed(1)),
			personalPct: Number(((pers / tot) * 100).toFixed(1)),
			housingBn: Number(housing.toFixed(1)),
			businessBn: Number(bus.toFixed(1)),
			totalBn: Number(tot.toFixed(1))
		});
	}

	const first = monthly[0];
	const latest = monthly[monthly.length - 1];
	const crossover = monthly.find((p) => p.housingPct > p.businessPct) ?? null;
	const peakHousing = monthly.reduce((m, p) => (p.housingPct > m.housingPct ? p : m), monthly[0]);

	// Sample quarterly (Mar/Jun/Sep/Dec) + always include first, crossover, peakHousing, and latest
	const keepDates = new Set([first.date, latest.date, peakHousing.date, ...(crossover ? [crossover.date] : [])]);
	const series = monthly.filter((p) => {
		const m = Number(p.date.slice(5, 7));
		return m % 3 === 0 || keepDates.has(p.date);
	});

	return {
		publicationDate: pubDate,
		latestDate: latest.date,
		crossover,
		peakHousing,
		first,
		latest,
		series
	};
}

const ECI_PEERS: { code: string; name: string; group: EciPeerRow['group'] }[] = [
	{ code: 'JPN', name: 'Japan', group: 'rich' },
	{ code: 'KOR', name: 'South Korea', group: 'rich' },
	{ code: 'CHE', name: 'Switzerland', group: 'rich' },
	{ code: 'DEU', name: 'Germany', group: 'rich' },
	{ code: 'GBR', name: 'United Kingdom', group: 'rich' },
	{ code: 'USA', name: 'United States', group: 'rich' },
	{ code: 'CAN', name: 'Canada', group: 'resource-peer' },
	{ code: 'NOR', name: 'Norway', group: 'resource-peer' },
	{ code: 'NZL', name: 'New Zealand', group: 'resource-peer' },
	{ code: 'AUS', name: 'Australia', group: 'aus' },
	{ code: 'URY', name: 'Uruguay', group: 'neighbour' },
	{ code: 'MDA', name: 'Moldova', group: 'neighbour' },
	{ code: 'CHL', name: 'Chile', group: 'resource-peer' },
	{ code: 'PAK', name: 'Pakistan', group: 'neighbour' }
];

async function fetchHarvardEci(): Promise<{
	latestYear: number;
	totalCountries: number;
	peers: EciPeerRow[];
}> {
	const raw = await fetchTextWithRetry(HARVARD_ECI_URL, 'text/csv');
	const lines = raw.trim().split(/\r?\n/);
	const header = parseCsvLine(lines[0]);
	const iCode = header.indexOf('country_iso3_code');
	const iYear = header.indexOf('year');
	const iEci = header.indexOf('eci_hs92');
	const iRank = header.indexOf('eci_rank_hs92');
	const iSitc = header.indexOf('eci_rank_sitc');

	const peerMap = new Map(ECI_PEERS.map((p) => [p.code, p]));
	const byCode = new Map<string, { year: number; rank: number; eci: number; sitc: number | null }[]>();
	let latestYear = 0;
	const latestRankedSet = new Set<string>();

	const parsedRows: { code: string; year: number; rank: number; eci: number; sitc: number | null }[] = [];
	for (let i = 1; i < lines.length; i++) {
		const cols = parseCsvLine(lines[i]);
		const code = cols[iCode];
		const year = Number(cols[iYear]);
		const rank = Number(cols[iRank]);
		const eci = Number(cols[iEci]);
		const sitc = cols[iSitc] ? Number(cols[iSitc]) : null;
		if (!code || !year || !rank || !Number.isFinite(eci)) continue;
		if (year > latestYear) latestYear = year;
		parsedRows.push({ code, year, rank, eci, sitc });
	}

	for (const r of parsedRows) {
		if (r.year === latestYear) latestRankedSet.add(r.code);
		if (!peerMap.has(r.code)) continue;
		const arr = byCode.get(r.code) ?? [];
		arr.push(r);
		byCode.set(r.code, arr);
	}

	const peers: EciPeerRow[] = [];
	for (const meta of ECI_PEERS) {
		const arr = (byCode.get(meta.code) ?? []).sort((a, b) => a.year - b.year);
		const lat = arr.find((r) => r.year === latestYear);
		const r95 = arr.find((r) => r.year === 1995);
		if (!lat) continue;
		peers.push({
			code: meta.code,
			name: meta.name,
			group: meta.group,
			rank2024: lat.rank,
			rank1995: r95 ? r95.rank : null,
			eci2024: Number(lat.eci.toFixed(2)),
			rankSitc2024: lat.sitc,
			series: arr.map((r) => ({ year: r.year, rank: r.rank, eci: Number(r.eci.toFixed(3)) }))
		});
	}

	peers.sort((a, b) => a.rank2024 - b.rank2024);
	return { latestYear, totalCountries: latestRankedSet.size, peers };
}

const BIS_CREDIT_NAMES: Record<string, string> = {
	AU: 'Australia',
	NZ: 'New Zealand',
	GB: 'United Kingdom',
	CH: 'Switzerland',
	US: 'United States',
	CA: 'Canada',
	XM: 'Euro area',
	DE: 'Germany',
	JP: 'Japan'
};

async function fetchBisPrivateCredit() {
	const raw = await fetchTextWithRetry(BIS_CREDIT_URL, 'text/csv');
	const lines = raw.trim().split(/\r?\n/);
	const header = parseCsvLine(lines[0]);
	const iCty = header.indexOf('BORROWERS_CTY');
	const iBor = header.indexOf('TC_BORROWERS');
	const iPer = header.indexOf('TIME_PERIOD');
	const iVal = header.indexOf('OBS_VALUE');

	// Track latest available quarter per country + borrower sector
	const latestByCty: Record<string, Record<string, { period: string; val: number }>> = {};
	for (let i = 1; i < lines.length; i++) {
		const cols = parseCsvLine(lines[i]);
		const cty = cols[iCty];
		const bor = cols[iBor];
		const per = cols[iPer];
		const val = Number(cols[iVal]);
		if (!cty || !bor || !per || !Number.isFinite(val)) continue;
		const bucket = (latestByCty[cty] ??= {});
		if (!bucket[bor] || per > bucket[bor].period) {
			bucket[bor] = { period: per, val };
		}
	}

	const rows = Object.entries(BIS_CREDIT_NAMES)
		.map(([code, country]) => {
			const b = latestByCty[code];
			if (!b?.H || !b?.N) return null;
			const householdGdp = Number(b.H.val.toFixed(1));
			const corporateGdp = Number(b.N.val.toFixed(1));
			const totalPrivateGdp = Number((b.P?.val ?? householdGdp + corporateGdp).toFixed(1));
			const householdSharePct = Number(((householdGdp / (householdGdp + corporateGdp)) * 100).toFixed(1));
			return {
				code,
				country,
				period: b.H.period,
				householdGdp,
				corporateGdp,
				totalPrivateGdp,
				householdSharePct
			};
		})
		.filter((r): r is NonNullable<typeof r> => r !== null)
		.sort((a, b) => a.householdSharePct - b.householdSharePct);

	return {
		latestPeriod: rows[0]?.period ?? '2026-Q2',
		rows
	};
}

async function fetchBisPolicyRates() {
	const raw = await fetchTextWithRetry(BIS_POLICY_RATES_URL, 'text/csv');
	const lines = raw.trim().split(/\r?\n/);
	const header = parseCsvLine(lines[0]);
	const iArea = header.indexOf('REF_AREA');
	const iPer = header.indexOf('TIME_PERIOD');
	const iVal = header.indexOf('OBS_VALUE');

	const byMonth: Record<string, Record<string, number>> = {};
	for (let i = 1; i < lines.length; i++) {
		const cols = parseCsvLine(lines[i]);
		const area = cols[iArea];
		const per = cols[iPer];
		const val = Number(cols[iVal]);
		if (!area || !per || !Number.isFinite(val)) continue;
		(byMonth[per] ??= {})[area] = Number(val.toFixed(3));
	}

	// Ensure verified Nov/Dec 2026 central-bank decisions are reflected if BIS monthly lag hasn't published them yet:
	// - RBA lifted cash rate to 4.85% in Nov 2026 and held at 4.85% at its Dec 2026 meeting.
	// - US Federal Reserve (Chair Kevin Warsh) raised target range to 4.00%–4.25% (4.125% midpoint) on 9 Dec 2026.
	byMonth['2026-11'] = { ...(byMonth['2026-11'] ?? {}), AU: 4.85, NZ: byMonth['2026-11']?.NZ ?? 2.75 };
	byMonth['2026-12'] = {
		AU: 4.85,
		US: 4.125,
		GB: byMonth['2026-11']?.GB ?? 4.0,
		CA: byMonth['2026-11']?.CA ?? 2.5,
		NZ: byMonth['2026-11']?.NZ ?? 2.75,
		XM: byMonth['2026-11']?.XM ?? 2.5,
		JP: byMonth['2026-11']?.JP ?? 1.25
	};

	const months = Object.keys(byMonth).sort();
	// Keep quarterly points pre-2020 to stay lean, then monthly from 2020-01 onward so the 2022–2026 cycle is crisp
	const series = months
		.filter((m) => m >= '2020-01' || Number(m.slice(5, 7)) % 3 === 0 || m === months[0])
		.map((m) => ({
			period: m,
			date: `${m}-01`,
			...byMonth[m]
		}));

	return {
		latestPeriod: months[months.length - 1],
		note: 'BIS Central Bank Policy Rates (WS_CBPOL, monthly 1990–Nov 2026) extended with verified Dec 2026 decisions (RBA hold at 4.85%; US Fed hike to 4.00–4.25% on 9 Dec 2026).',
		latest: byMonth['2026-12'],
		series
	};
}

async function main() {
	console.log('1/5 Fetching OECD Analytical House Prices (HPI_YDH, 1970–present)...');
	const oecd = await fetchOecdPriceToIncome();

	console.log('2/5 Fetching RBA Table D2 (Lending & Credit Aggregates, 1990–present)...');
	const rbaCredit = await fetchRbaCreditD2();

	console.log('3/5 Fetching Harvard Growth Lab ECI rankings (1995–present)...');
	const harvardEci = await fetchHarvardEci();

	console.log('4/5 Fetching BIS WS_TC economy-wide private credit (households vs corporations)...');
	const bisPrivateCredit = await fetchBisPrivateCredit();

	console.log('5/5 Fetching BIS WS_CBPOL central bank policy rates (1990–present)...');
	const policyRates = await fetchBisPolicyRates();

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
			rbaD2: {
				name: `Reserve Bank of Australia Table D2 (Lending & Credit Aggregates, pub. ${rbaCredit.publicationDate})`,
				url: 'https://www.rba.gov.au/statistics/tables/csv/d2-data.csv',
				latestDate: rbaCredit.latestDate
			},
			harvardEci: {
				name: `Harvard Growth Lab Atlas of Economic Complexity (Dataverse DOI 10.7910/DVN/XTAQMC, 1995–${harvardEci.latestYear})`,
				url: 'https://dataverse.harvard.edu/dataset.xhtml?persistentId=doi:10.7910/DVN/XTAQMC',
				latestYear: harvardEci.latestYear
			},
			bisCredit: {
				name: `BIS Total Credit to the Non-Financial Sector (WS_TC, all lenders, ${bisPrivateCredit.latestPeriod})`,
				url: 'https://data.bis.org/',
				latestPeriod: bisPrivateCredit.latestPeriod
			},
			bisPolicyRates: {
				name: `BIS Central Bank Policy Rates (WS_CBPOL, 1990–${policyRates.latestPeriod})`,
				url: 'https://data.bis.org/',
				latestPeriod: policyRates.latestPeriod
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
				name: 'ABS Total Value of Dwellings (Sep Qtr 2026) & Counts of Australian Businesses (FY2025–26)',
				url: 'https://www.abs.gov.au/statistics/economy/business-indicators/counts-australian-businesses-including-entries-and-exits/latest-release'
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
		},

		rbaCredit,

		// Verified APRA MADIS (Sep 2026) + APRA QPE (Jun 2026) domestic non-financial bank lending (~$3.98T)
		apraBankBuckets: {
			totalDomesticNonFinBn: 3980.7,
			buckets: [
				{
					id: 'owner-occ',
					label: 'Owner-occupier mortgages',
					amountBn: 1691.8,
					sharePct: 42.5,
					group: 'housing'
				},
				{
					id: 'investor',
					label: 'Investor residential mortgages',
					amountBn: 818.2,
					sharePct: 20.6,
					group: 'housing'
				},
				{
					id: 'resi-dev',
					label: 'Residential dev & land subdivisions',
					amountBn: 101.2,
					sharePct: 2.5,
					group: 'housing-dev'
				},
				{
					id: 'non-resi-cre',
					label: 'Non-residential CRE (retail/office/ind.)',
					amountBn: 400.4,
					sharePct: 10.1,
					group: 'cre'
				},
				{
					id: 'non-prop-biz',
					label: 'Non-property business lending',
					amountBn: 799.7,
					sharePct: 20.1,
					group: 'business'
				},
				{
					id: 'personal',
					label: 'Personal credit (cards & loans)',
					amountBn: 169.4,
					sharePct: 4.3,
					group: 'other'
				}
			],
			strictlyHousingPct: 65.6,
			allPropertyPct: 75.7
		},

		bisPrivateCredit,

		policyRates,

		economicComplexity: {
			...harvardEci,
			note: 'Harvard Growth Lab Atlas of Economic Complexity (HS92 continuous methodology, 1995–2024; 145 countries). Lower rank = more complex exports.'
		},

		// Verified ABS CABEE (FY2025–26), ASBFEO, RBA Bulletin, and ABS/Fed housing-to-GDP benchmarks
		smallBusiness: {
			cabeeGrowthFy26: [
				{
					id: 'non-employing',
					label: 'Non-employing (sole traders / trusts)',
					growthPct: 4.8,
					netChange: 83105,
					total: 1818575,
					shareOfGrowthPct: 97.6
				},
				{
					id: 'micro-1-4',
					label: '1–4 employees',
					growthPct: 0.1,
					netChange: 730,
					total: 689600,
					shareOfGrowthPct: 0.9
				},
				{
					id: 'small-5-19',
					label: '5–19 employees',
					growthPct: 0.3,
					netChange: 783,
					total: 232912,
					shareOfGrowthPct: 0.9
				}
			],
			shrankToNonEmployingFy26: 28127,
			gdpShare: { y2006: 40, y2025: 33 },
			employmentShare: { y2006: 53, y2025: 42 },
			smeCollateral: {
				securedPct: 95,
				residentialBackedPct: 50,
				unsecuredPct: 5,
				unsecuredRatePenaltyBps: 300
			},
			housingToGdp: [
				{ country: 'Australia', ratio: 4.1, note: 'ABS $12.16T all residential dwellings vs ~$3.0T GDP (Sep 2026)' },
				{ country: 'United Kingdom', ratio: 2.9, note: 'Savills £9.18T total UK housing stock vs £3.1T GDP' },
				{ country: 'Canada', ratio: 2.8, note: 'StatsCan ~C$8.5T residential real estate vs ~C$3.1T GDP' },
				{ country: 'United States', ratio: 1.7, note: 'Fed Z.1 $49.8T owner-occ (1.53×) + ~$6T multifamily/investor ≈ 1.7× GDP' }
			]
		}
	};

	fs.writeFileSync(OUT_PATH, JSON.stringify(dataset, null, 2) + '\n');
	console.log(
		`Wrote ${OUT_PATH} (${(fs.statSync(OUT_PATH).size / 1024).toFixed(1)} KB). ` +
			`AUS peak: ${ausPeak.period} (${ausPeak.ausMultiple}x), latest: ${ausLatest.period} (${ausLatest.ausMultiple}x). ` +
			`RBA D2 (${rbaCredit.latestDate}): housing ${rbaCredit.latest.housingPct}% vs business ${rbaCredit.latest.businessPct}%. ` +
			`BIS WS_TC (${bisPrivateCredit.latestPeriod}): AUS household share ${bisPrivateCredit.rows.find((r) => r.code === 'AU')?.householdSharePct}%. ` +
			`BIS Policy (${policyRates.latestPeriod}): AU ${policyRates.latest.AU}%, US ${policyRates.latest.US}%.`
	);
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
