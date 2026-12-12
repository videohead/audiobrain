/**
 * LLM connection settings stored per browser in localStorage.
 * Empty fields fall back to build-time defaults.
 */
import type { LlmSettings } from './types';

const KEY = 'audiobrain.llm.v1';

export const EMPTY_SETTINGS: LlmSettings = { baseUrl: '', apiKey: '', model: '' };

export function loadLlmSettings(): LlmSettings {
  try {
    return { ...EMPTY_SETTINGS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<LlmSettings>) };
  } catch {
    return { ...EMPTY_SETTINGS };
  }
}

export function saveLlmSettings(s: LlmSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch { /* quota or private mode — ignore */ }
}

/** Merge browser overrides with build-time defaults. */
export function resolveLlmSettings(override: LlmSettings): LlmSettings {
  const pick = (key: keyof LlmSettings, fallback: string): string =>
    override[key]?.trim() || fallback;
  return {
    baseUrl: pick('baseUrl', typeof __LLM_BASE_URL__ === 'string' ? __LLM_BASE_URL__ : '').replace(/\/+$/, ''),
    apiKey: pick('apiKey', typeof __LLM_API_KEY__ === 'string' ? __LLM_API_KEY__ : ''),
    model: pick('model', typeof __LLM_MODEL__ === 'string' ? __LLM_MODEL__ : ''),
  };
}
