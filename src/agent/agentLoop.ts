/**
 * Client-side agent loop.
 *
 * Runs entirely in the browser: streams from an OpenAI-compatible endpoint
 * (via nginx proxy to LiteLLM), executes tools locally against the Zustand store,
 * and emits AgentEvent for the UI to render incrementally.
 */
import type { AgentEvent, ChatMessage, LlmSettings, ToolResult } from './types';
import { toolDefinitions, executeTool, type AgentStore } from './tools';
import { SYSTEM_PROMPT } from './systemPrompt';
import { resolveLlmSettings } from './llmSettings';

const MAX_STEPS = 8;

function authHeaders(llm: LlmSettings): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    ...(llm.apiKey ? { Authorization: `Bearer ${llm.apiKey}` } : {}),
  };
}

/** One streamed completion; returns the assembled assistant message. */
async function streamCompletion(
  llm: LlmSettings,
  messages: ChatMessage[],
  onDelta: (t: string) => void,
  signal?: AbortSignal,
): Promise<ChatMessage> {
  const res = await fetch(`${llm.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: authHeaders(llm),
    body: JSON.stringify({
      model: llm.model,
      messages,
      tools: toolDefinitions,
      tool_choice: 'auto',
      temperature: 0.3,
      stream: true,
    }),
    signal,
  });

  if (!res.ok || !res.body) {
    throw new Error(`LLM request failed (${res.status}): ${(await res.text()).slice(0, 500)}`);
  }

  let content = '';
  const calls = new Map<number, { id: string; name: string; arguments: string }>();
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  outer: while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx: number;
    while ((idx = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') break outer;
      let json: Record<string, unknown>;
      try { json = JSON.parse(payload) as Record<string, unknown>; } catch { continue; }
      if (json.error) throw new Error((json.error as { message?: string }).message ?? JSON.stringify(json.error));
      const choices = json.choices as Array<{ delta?: Record<string, unknown> }> | undefined;
      const delta = choices?.[0]?.delta;
      if (!delta) continue;
      if (typeof delta.content === 'string' && delta.content) {
        content += delta.content;
        onDelta(delta.content);
      }
      for (const tc of (delta.tool_calls as Array<{ index?: number; id?: string; function?: { name?: string; arguments?: string } }>) ?? []) {
        const i = tc.index ?? 0;
        const cur = calls.get(i) ?? { id: '', name: '', arguments: '' };
        if (tc.id) cur.id = tc.id;
        if (tc.function?.name) cur.name += tc.function.name;
        if (tc.function?.arguments) cur.arguments += tc.function.arguments;
        calls.set(i, cur);
      }
    }
  }

  const msg: ChatMessage = { role: 'assistant', content: content || null };
  if (calls.size) {
    msg.tool_calls = [...calls.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([i, c]) => ({
        id: c.id || `call_${i}`,
        type: 'function' as const,
        function: { name: c.name, arguments: c.arguments || '{}' },
      }));
  }
  return msg;
}

function summarize(name: string, ok: boolean, result: unknown, error?: string): string {
  if (!ok) return `error: ${error}`;
  if (name === 'GetProject') return 'read project';
  if (name === 'ListOperators') {
    const ops = result as Array<{ kind: string }>;
    return `${Array.isArray(ops) ? ops.length : '?'} operator types`;
  }
  if (name === 'ListPresets') return 'listed presets';
  return (result as { message?: string })?.message ?? 'ok';
}

/** List available models from the endpoint. */
export async function listModels(settings: LlmSettings): Promise<string[]> {
  const llm = resolveLlmSettings(settings);
  const res = await fetch(`${llm.baseUrl}/models`, { headers: authHeaders(llm) });
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 300)}`);
  const data = await res.json() as { data?: Array<{ id: string }>; models?: Array<{ id: string }> };
  const items = data.data ?? data.models ?? [];
  return items.map(m => m.id).filter(Boolean).sort();
}

/** Run the agentic loop. All tool calls execute locally. */
export async function runAgentLoop(
  store: AgentStore,
  settings: LlmSettings,
  history: ChatMessage[],
  emit: (e: AgentEvent) => void,
  signal?: AbortSignal,
): Promise<ChatMessage[]> {
  const llm = resolveLlmSettings(settings);
  if (!llm.baseUrl) {
    emit({ type: 'error', error: 'No LLM endpoint configured. Open settings (⚙) to set a Server URL and API key.' });
    return history;
  }

  const messages: ChatMessage[] = [{ role: 'system', content: SYSTEM_PROMPT }, ...history];
  try {
    for (let step = 0; step < MAX_STEPS; step++) {
      const msg = await streamCompletion(llm, messages, t => emit({ type: 'delta', text: t }), signal);
      messages.push(msg);
      emit({ type: 'message', message: msg });

      if (!msg.tool_calls?.length) break;

      for (const call of msg.tool_calls) {
        emit({ type: 'tool_call', name: call.function.name, args: call.function.arguments });

        let toolResult: ToolResult;
        try {
          const args = call.function.arguments.trim() ? JSON.parse(call.function.arguments) as Record<string, unknown> : {};
          toolResult = await Promise.resolve(executeTool(store, call.function.name, args));
        } catch (e) {
          toolResult = { ok: false, error: `Could not parse tool arguments: ${(e as Error).message}` };
        }

        const content = toolResult.ok ? JSON.stringify(toolResult.result) : `ERROR: ${toolResult.error}`;
        emit({
          type: 'tool_result',
          name: call.function.name,
          ok: toolResult.ok,
          summary: summarize(call.function.name, toolResult.ok, toolResult.ok ? toolResult.result : undefined, toolResult.ok ? undefined : toolResult.error),
        });

        const toolMsg: ChatMessage = { role: 'tool', tool_call_id: call.id, name: call.function.name, content };
        messages.push(toolMsg);
        emit({ type: 'message', message: toolMsg });
      }
    }

    const finalHistory = messages.slice(1); // drop system prompt
    emit({ type: 'done', history: finalHistory });
    return finalHistory;
  } catch (e) {
    if ((e as Error).name === 'AbortError') {
      const finalHistory = messages.slice(1);
      emit({ type: 'done', history: finalHistory });
      return finalHistory;
    }
    emit({ type: 'error', error: (e as Error).message });
    return history;
  }
}
