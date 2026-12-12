import { useRef, useState } from 'react';
import { clamp, formatParameterValue, parseParameterNumber, snapToStep } from './parameterFormatting';

interface NumericValueInputProps {
  value: number;
  step: number;
  min: number;
  max: number;
  label: string;
  unit?: string;
  className?: string;
  onCommit: (next: number) => void;
}

export function NumericValueInput({ value, step, min, max, label, unit, className, onCommit }: NumericValueInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const committedRef = useRef(false);
  const cancelledRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const commit = () => {
    if (draft === null) return;
    const parsed = parseParameterNumber(draft);
    setDraft(null);
    if (parsed === null) return;
    const next = snapToStep(clamp(parsed, min, max), min, max, step);
    if (next !== value) {
      committedRef.current = true;
      onCommit(next);
    }
  };

  return (
    <input
      ref={inputRef}
      type="text"
      inputMode="decimal"
      className={className}
      aria-label={`${label} value`}
      value={draft ?? formatParameterValue(value, unit)}
      onFocus={() => { committedRef.current = false; cancelledRef.current = false; setDraft(formatParameterValue(value, unit).replace(unit ? ` ${unit}` : '', '').trim()); }}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => { if (!committedRef.current && !cancelledRef.current) commit(); }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Enter') { event.preventDefault(); commit(); inputRef.current?.blur(); }
        if (event.key === 'Escape') { event.preventDefault(); cancelledRef.current = true; setDraft(null); inputRef.current?.blur(); }
      }}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    />
  );
}