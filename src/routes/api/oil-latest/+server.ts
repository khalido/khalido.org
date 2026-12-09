import type { RequestHandler } from './$types';

export const prerender = false;

interface DailyBar {
	date: string;
	open: number | null;
	high: number | null;
	low: number | null;
	close: number | null;
	volume: number | null;
}

export const GET: RequestHandler = async () => {
	try {
		const url = 'https://query1.finance.yahoo.com/v8/finance/chart/BZ%3DF?range=3mo&interval=1d';
		const res = await fetch(url, {
			headers: { 'User-Agent': 'Mozilla/5.0 (compatible; khalido.org/1.0)' }
		});
		if (!res.ok) {
			return Response.json(
				{ ok: false, error: `Upstream returned ${res.status}` },
				{ status: 502 }
			);
		}
		const json = (await res.json()) as {
			chart?: {
				result?: Array<{
					timestamp?: number[];
					indicators?: {
						quote?: Array<{
							open?: Array<number | null>;
							high?: Array<number | null>;
							low?: Array<number | null>;
							close?: Array<number | null>;
							volume?: Array<number | null>;
						}>;
					};
				}>;
			};
		};

		const result = json.chart?.result?.[0];
		const timestamps = result?.timestamp ?? [];
		const q = result?.indicators?.quote?.[0] ?? {};

		const brentDaily: DailyBar[] = timestamps
			.map((ts, i) => ({
				date: new Date(ts * 1000).toISOString().split('T')[0],
				open: typeof q.open?.[i] === 'number' ? Number(q.open[i]!.toFixed(2)) : null,
				high: typeof q.high?.[i] === 'number' ? Number(q.high[i]!.toFixed(2)) : null,
				low: typeof q.low?.[i] === 'number' ? Number(q.low[i]!.toFixed(2)) : null,
				close: typeof q.close?.[i] === 'number' ? Number(q.close[i]!.toFixed(2)) : null,
				volume: typeof q.volume?.[i] === 'number' ? q.volume[i]! : null
			}))
			.filter((d) => d.close !== null);

		return Response.json(
			{
				ok: true,
				fetchedAt: new Date().toISOString(),
				brentDaily
			},
			{
				headers: {
					'Cache-Control': 'public, max-age=1800'
				}
			}
		);
	} catch (err) {
		return Response.json(
			{ ok: false, error: err instanceof Error ? err.message : String(err) },
			{ status: 502 }
		);
	}
};
