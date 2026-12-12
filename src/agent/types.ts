/**
 * Shared types for the agent chat sidebar.
 * Mirrors the OpenAI chat-completions wire format where possible.
 */

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
  name?: string;
}

export interface ToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

export type AgentEvent =
  | { type: 'delta'; text: string }
  | { type: 'tool_call'; name: string; args: string }
  | { type: 'tool_result'; name: string; ok: boolean; summary: string }
  | { type: 'message'; message: ChatMessage }
  | { type: 'done'; history: ChatMessage[] }
  | { type: 'error'; error: string };

export interface LlmSettings {
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface ToolDefinition {
  type: 'function';
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export type ToolResult = { ok: true; result: unknown } | { ok: false; error: string };
