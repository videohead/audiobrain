import { useEffect, useRef, useState } from 'react';
import { Bot, Settings, Trash2, X, Square, Send } from 'lucide-react';
import type { AgentEvent, ChatMessage, LlmSettings } from '../agent/types';
import { runAgentLoop, listModels } from '../agent/agentLoop';
import type { AgentStore } from '../agent/tools';
import { loadLlmSettings, saveLlmSettings } from '../agent/llmSettings';
import { LlmSettingsPanel } from './LlmSettingsPanel';

interface Props {
  store: AgentStore;
  onCollapse?: () => void;
}

interface Line { kind: 'user' | 'assistant' | 'tool' | 'error'; text: string }

const SUGGESTIONS = [
  'Load the Shapes preset',
  'Add a low-pass filter after the oscillator',
  'Explain the signal flow',
  'Set the LFO rate to 2 Hz',
  'List available operators',
];

export function ChatPanel({ store, onCollapse }: Props) {
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const [lines, setLines] = useState<Line[]>([
    { kind: 'assistant', text: 'Hi, I\u2019m Audio Brain. Describe the instrument you want to build, or ask me to explain or change the current patch.' },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<LlmSettings>(() => loadLlmSettings());
  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [lines]);

  const configured = Boolean(settings.apiKey || settings.baseUrl);

  async function send(text: string) {
    const msg = text.trim();
    if (!msg || busy) return;
    setInput('');
    setLines(l => [...l, { kind: 'user', text: msg }]);
    setBusy(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    let streaming = false;

    const onEvent = (e: AgentEvent) => {
      switch (e.type) {
        case 'delta':
          setLines(l => {
            if (streaming) {
              const copy = l.slice();
              copy[copy.length - 1] = { kind: 'assistant', text: copy[copy.length - 1]!.text + e.text };
              return copy;
            }
            streaming = true;
            return [...l, { kind: 'assistant', text: e.text }];
          });
          break;
        case 'tool_call':
          streaming = false;
          setLines(l => [...l, { kind: 'tool', text: `\u2192 ${e.name}(${e.args.length > 120 ? e.args.slice(0, 120) + '\u2026' : e.args})` }]);
          break;
        case 'tool_result':
          setLines(l => [...l, { kind: e.ok ? 'tool' : 'error', text: `\u2190 ${e.summary}` }]);
          break;
        case 'error':
          streaming = false;
          setLines(l => [...l, { kind: 'error', text: e.error }]);
          break;
        case 'message':
          if (e.message.role === 'assistant') streaming = false;
          break;
        default:
          break;
      }
    };

    try {
      const next = await runAgentLoop(store, settings, [...history, { role: 'user', content: msg }], onEvent, ctrl.signal);
      setHistory(next);
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setLines(l => [...l, { kind: 'error', text: (err as Error).message }]);
      }
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  }

  return (
    <div className="chat-panel">
      <header className="chat-header">
        <Bot size={15} />
        <h2>Agent</h2>
        <button
          className={`chat-status-pill ${configured ? 'configured' : 'unconfigured'}`}
          title={configured ? `${settings.model || 'default model'} @ ${settings.baseUrl || 'build default'}` : 'No LLM configured'}
          onClick={() => setSettingsOpen(o => !o)}
        >
          {configured ? (settings.model || 'LLM ready') : 'configure \u2699'}
        </button>
        <div className="chat-header-actions">
          <button className="icon-button" title="LLM settings" aria-label="LLM settings" onClick={() => setSettingsOpen(o => !o)}><Settings size={14} /></button>
          <button className="icon-button" title="Clear conversation" aria-label="Clear conversation" onClick={() => { setHistory([]); setLines([]); }}><Trash2 size={14} /></button>
          {onCollapse && <button className="icon-button" title="Close agent panel" aria-label="Close agent panel" onClick={onCollapse}><X size={14} /></button>}
        </div>
      </header>

      {settingsOpen ? (
        <LlmSettingsPanel
          value={settings}
          onSave={s => { setSettings(s); saveLlmSettings(s); }}
          onClose={() => setSettingsOpen(false)}
          onLoadModels={listModels}
        />
      ) : (
        <>
          <div className="chat-messages">
            {lines.map((l, i) => (
              <div key={i} className={`chat-bubble chat-bubble-${l.kind}`} title={l.kind === 'tool' ? l.text : undefined}>
                {l.text}
              </div>
            ))}
            {busy && <div className="chat-thinking">thinking\u2026</div>}
            <div ref={bottomRef} />
          </div>

          <div className="chat-suggestions">
            {SUGGESTIONS.map(s => (
              <button key={s} className="suggestion-chip" disabled={busy} onClick={() => void send(s)}>{s}</button>
            ))}
          </div>

          <form className="chat-input-bar" onSubmit={e => { e.preventDefault(); void send(input); }}>
            <input
              className="chat-input"
              placeholder="Ask or instruct\u2026 (e.g. \u201cAdd a reverb effect\u201d)"
              value={input}
              onChange={e => setInput(e.target.value)}
              disabled={busy}
            />
            {busy
              ? <button type="button" className="icon-button danger" onClick={() => abortRef.current?.abort()} title="Stop generation"><Square size={14} /></button>
              : <button type="submit" className="chat-send-button" disabled={!input.trim()} title="Send message"><Send size={14} /></button>}
          </form>
        </>
      )}
    </div>
  );
}
