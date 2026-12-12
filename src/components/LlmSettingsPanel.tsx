import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { LlmSettings } from '../agent/types';

interface Props {
  value: LlmSettings;
  onSave: (s: LlmSettings) => void;
  onClose: () => void;
  onLoadModels: (settings: LlmSettings) => Promise<string[]>;
}

export function LlmSettingsPanel({ value, onSave, onClose, onLoadModels }: Props) {
  const [draft, setDraft] = useState<LlmSettings>(value);
  const [prevValue, setPrevValue] = useState(value);
  const [models, setModels] = useState<string[] | null>(null);
  const [status, setStatus] = useState<{ kind: 'idle' | 'loading' | 'ok' | 'error'; text?: string }>({ kind: 'idle' });
  const [showKey, setShowKey] = useState(false);

  // Sync draft when the parent value prop changes (React-safe pattern).
  if (value !== prevValue) {
    setPrevValue(value);
    setDraft(value);
  }

  async function loadModels() {
    setStatus({ kind: 'loading' });
    try {
      const list = await onLoadModels(draft);
      setModels(list);
      setStatus({ kind: 'ok', text: `${list.length} models available` });
      if (!draft.model && list.length) setDraft(d => ({ ...d, model: list[0]! }));
    } catch (e) {
      setModels(null);
      setStatus({ kind: 'error', text: (e as Error).message });
    }
  }

  return (
    <div className="chat-settings">
      <p className="chat-settings-help">
        Any OpenAI-compatible endpoint: LiteLLM, OpenAI, Ollama, vLLM.
        Empty fields fall back to build-time defaults.
        Settings are saved in this browser only.
      </p>

      <label className="chat-settings-field">
        Server URL
        <input
          type="text"
          value={draft.baseUrl}
          placeholder="/api/llm/v1"
          autoComplete="off"
          spellCheck={false}
          onChange={e => setDraft({ ...draft, baseUrl: e.target.value })}
        />
      </label>

      <label className="chat-settings-field">
        API key
        <input
          type={showKey ? 'text' : 'password'}
          value={draft.apiKey}
          placeholder="sk-…"
          autoComplete="off"
          spellCheck={false}
          onChange={e => setDraft({ ...draft, apiKey: e.target.value })}
        />
        <label className="chat-settings-checkbox">
          <input type="checkbox" checked={showKey} onChange={e => setShowKey(e.target.checked)} /> show key
        </label>
      </label>

      <div className="chat-settings-model-row">
        <label className="chat-settings-field">
          Model
          <input
            type="text"
            value={draft.model}
            placeholder="gpt-4o-mini"
            autoComplete="off"
            spellCheck={false}
            onChange={e => setDraft({ ...draft, model: e.target.value })}
          />
        </label>
        <button className="secondary-button" onClick={() => void loadModels()} disabled={status.kind === 'loading'}>
          {status.kind === 'loading' ? <><Loader2 size={12} className="spinning" /> Loading…</> : 'Load models'}
        </button>
      </div>

      {models && (
        <select
          className="chat-settings-select"
          value={models.includes(draft.model) ? draft.model : ''}
          onChange={e => setDraft({ ...draft, model: e.target.value })}
        >
          <option value="">— pick from {models.length} models —</option>
          {models.map(m => <option key={m} value={m}>{m}</option>)}
        </select>
      )}

      {status.text && (
        <div className={`chat-settings-status ${status.kind === 'error' ? 'error' : 'success'}`}>
          {status.text}
        </div>
      )}

      <div className="chat-settings-actions">
        <button className="secondary-button" onClick={() => { onSave(draft); onClose(); }}>Save</button>
        <button className="subtle-button" onClick={() => setDraft({ baseUrl: '', apiKey: '', model: '' })}>Clear</button>
        <button className="subtle-button" onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}
