// See https://svelte.dev/docs/kit/types#app.d.ts
declare global {
	namespace App {
		// interface Error {}
		// interface Locals {}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}
}

declare module 'svelte/elements' {
	interface HTMLCanvasAttributes {
		content?: string;
	}
	interface HTMLAttributes<T> {
		drawable?: boolean;
	}
}

declare module '@moonshine-ai/moonshine-js';

export {};
