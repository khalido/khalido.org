<script lang="ts">
	import ArticleLayout from '#lib/components/ArticleLayout.svelte';
	import OilPriceChart from '#lib/components/OilPriceChart.svelte';

	const meta = {
		slug: 'oil-prices',
		drawer: 'posts' as const,
		title: 'Oil Prices',
		hasExplicitTitle: true,
		date: '2026-12-09',
		summary:
			'Brent crude oil prices adjusted for inflation since 1987, plus live-refreshable recent daily prices.',
		tags: ['oil', 'energy', 'data'],
		mdUrl: null
	};
</script>

<svelte:head>
	<title>Oil Prices — khalido.org</title>
</svelte:head>

<ArticleLayout {meta} sidenotes={true}>
	<p>
		Brent crude oil prices adjusted for US inflation<sup><a
				href="#fn-cpi"
				id="fnref-cpi"
				data-footnote-ref>1</a
			></sup
		>
		since May 1987<sup><a href="#fn-1979" id="fnref-1979" data-footnote-ref>2</a></sup>, plus recent
		daily prices that refresh directly from EIA in your browser<sup><a
				href="#fn-eia"
				id="fnref-eia"
				data-footnote-ref>3</a
			></sup
		>.
	</p>

	<OilPriceChart />

	<section data-footnotes class="footnotes">
		<h2 id="footnote-label">Footnotes</h2>
		<ol>
			<li id="fn-cpi">
				<p>
					Inflation adjustment uses the US Consumer Price Index for All Urban Consumers
					(<code>CPIAUCSL</code> via FRED, seasonally adjusted), scaling each month by
					<code>latest CPI / month CPI</code> so every historical bar is expressed in late-2026 US
					dollars.
					<a href="#fnref-cpi" data-footnote-backref aria-label="Back to content">↩</a>
				</p>
			</li>
			<li id="fn-1979">
				<p>
					Why no 1979 oil shock on this chart? FRED’s Europe Brent spot series
					(<code>MCOILBRENTEU</code>) begins in May 1987 (and WTI <code>MCOILWTICO</code> in Jan
					1986). For scale, the 1979–80 Iranian Revolution shock peaked around $39.50 nominal —
					roughly $150–$160 in 2026 dollars, right beside the July 2008 peak.
					<a href="#fnref-1979" data-footnote-backref aria-label="Back to content">↩</a>
				</p>
			</li>
			<li id="fn-eia">
				<p>
					The page loads a pre-baked static snapshot first so it renders immediately, then checks
					the public US Energy Information Administration Open Data API straight from your browser
					(cached 6 hours in <code>localStorage</code>) with zero backend proxy cost.
					<a href="#fnref-eia" data-footnote-backref aria-label="Back to content">↩</a>
				</p>
			</li>
		</ol>
	</section>
</ArticleLayout>
