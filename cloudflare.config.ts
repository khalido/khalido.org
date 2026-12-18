import { defineConfig } from '@cloudflare/config/public';

export default defineConfig({
	worker: {
		name: 'khalido-org',
		compatibilityDate: '2026-12-08',
		compatibilityFlags: ['nodejs_als'],
		assets: {
			htmlHandling: 'drop-trailing-slash'
		},
		workersDev: true,
		previewUrls: true
	}
});
