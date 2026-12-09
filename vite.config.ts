import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-cloudflare';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig, type Plugin } from 'vite';

const ORT_CDN = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.24.1/dist/';
const TF_CDN = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.0-dev.20260914-8d85527a0/dist/';

/**
 * Prevent Vite/Rolldown from copying 25+ MiB `ort-wasm-*.wasm` binaries into
 * static assets (Cloudflare Workers Static Assets caps files at 25 MiB).
 * Both @huggingface/transformers and parakeet.js fetch ONNX WASM from jsDelivr
 * CDN at runtime via `wasmPaths`; this rewrites their dead `new URL(..., import.meta.url)`
 * fallbacks so the bundler never emits local `.wasm` copies.
 */
function externalizeOnnxWasm(): Plugin {
	return {
		name: 'externalize-onnx-wasm',
		enforce: 'pre',
		transform(code, id) {
			if (!code.includes('ort-wasm-')) return null;
			if (!id.includes('onnxruntime-web') && !id.includes('@huggingface/transformers')) return null;
			const base = id.includes('@huggingface/transformers') ? TF_CDN : ORT_CDN;
			const replaced = code.replace(
				/new URL\(\s*["'](ort-wasm-[^"']+\.(?:wasm|mjs))["']\s*,\s*import\.meta\.url\s*\)/g,
				(_, file: string) => `new URL("${base}${file}")`
			);
			return replaced === code ? null : { code: replaced, map: null };
		}
	};
}

export default defineConfig({
	plugins: [
		externalizeOnnxWasm(),
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter()
		})
	],
	worker: {
		format: 'es',
		plugins: () => [externalizeOnnxWasm()]
	}
});
