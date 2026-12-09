import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = ({ request, url }) => {
	const cf = (request as Request & { cf?: Record<string, unknown> }).cf;
	return Response.json({
		ok: true,
		runtime: 'cloudflare-workers',
		now: new Date().toISOString(),
		path: url.pathname,
		colo: typeof cf?.colo === 'string' ? cf.colo : 'local',
		country: typeof cf?.country === 'string' ? cf.country : 'local'
	});
};
