/// <reference types="vite/client" />

declare const __APP_VERSION__: string;
declare const __COMMIT_SHA__: string;

/** Build-time LLM defaults (injected by Vite define, may be empty strings). */
declare const __LLM_BASE_URL__: string;
declare const __LLM_API_KEY__: string;
declare const __LLM_MODEL__: string;
