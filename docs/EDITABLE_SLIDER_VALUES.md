# Editable Slider Values (typed readout next to a range slider)

**Status: implemented.** audiobrain now ships typed numeric readouts on every
numeric parameter via `src/components/NumericValueInput.tsx`,
`src/components/parameterFormatting.ts` and the numeric branch of
`src/components/ParameterControl.tsx`, with unit tests in
`src/components/ParameterControl.test.tsx`. The in-app Help dialog and the
README document the behavior for users.

The pattern originated in videobrain (`src/components/NumericValueInput.tsx`,
`NodeParameterControls.tsx`, `Inspector.tsx`). The remaining sections describe
how it was adapted to audiobrain and remain useful as a reference for extending
typed input to other slider surfaces (e.g. `ShapesPlayheadControls.tsx`,
`PerformanceSurface.tsx`), which are still slider-only.

## The pattern

A slider row normally renders:

```tsx
<label className="parameter-heading">
  <label>{label}</label>
  <output htmlFor={inputId}>{formatValue(value, unit)}</output>
</label>
<input id={inputId} type="range" ... />
```

`<output>` is read-only. To make it editable, replace it with a small text
input that:

1. Shows the formatted value while unfocused.
2. On focus, captures a draft string (so live-updating values don't fight the
   user's typing).
3. Commits on **Enter** or **blur**: parse → clamp to `[min, max]` → snap to
   `step` → call the change handler only if the value actually changed.
4. **Escape** cancels; unparsable drafts revert.
5. Stops pointer/click/key event propagation so the graph editor doesn't
   interpret drags/keys on the text field.

Both controls stay bound to the same state variable, so the slider thumb and
the typed value always agree.

## audiobrain-specific notes

- The target is the numeric branch of `ParameterControl.tsx`
  (`src/components/ParameterControl.tsx`). It uses:
  - `formatValue(value, unit)` — unit-aware formatting; keep using it for the
    unfocused display.
  - Token-based gestures: `onBegin?.(gesture)` / `onEnd?.(gesture)` where
    `gesture = \`${nodeId}:${parameter.id}:${inputId}\``. A typed commit should
    wrap the change in one gesture: `onBegin?.(gesture)` → `onChange(next)` →
    `onEnd?.(gesture)`.
  - `useId()` for `inputId`; keep the `<input id={inputId}>` association via
    `aria-label` or `htmlFor` on the text input.
- audiobrain has **no** clamp/snap helpers yet — port them (below).
- `src/styles.css` is minified (single line). Append the new rules at the end
  of the file; do not reformat it.
- The outer element is already a `<div className="parameter-control ...">`
  with a `.parameter-heading` row — no `<label>` wrapping problem like
  videobrain had, but verify no ancestor `<label>` wraps both inputs (a label
  with two focusable controls mis-associates clicks).
- `ShapesPlayheadControls.tsx` and `PerformanceSurface.tsx` also render
  `type="range"` sliders; apply the same change there if you want typed values
  everywhere.

## Step 1 — helpers

Create `src/components/parameterFormatting.ts` (or inline into
`ParameterControl.tsx`):

```ts
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function snapToStep(value: number, min: number, max: number, step: number): number {
  if (!(step > 0)) return clamp(value, min, max);
  const snapped = min + Math.round((value - min) / step) * step;
  return clamp(Number(snapped.toFixed(10)), min, max);
}

export function parseParameterNumber(text: string): number | null {
  const trimmed = text.trim();
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}
```

## Step 2 — the editable value component

Create `src/components/NumericValueInput.tsx`, adapted to audiobrain's
`formatValue` (unit-aware) and gesture tokens:

```tsx
import { useEffect, useRef, useState } from 'react';
import { clamp, parseParameterNumber, snapToStep } from './parameterFormatting';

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
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!draft && inputRef.current) inputRef.current.blur();
  }, [draft]);

  const display = draft ?? formatValue(value, unit);

  const commit = () => {
    if (draft === null) return;
    const parsed = parseParameterNumber(draft);
    setDraft(null);
    if (parsed === null) return;
    const next = snapToStep(clamp(parsed, min, max), min, max, step);
    if (next !== value) onCommit(next);
  };

  return (
    <input
      ref={inputRef}
      type="text"
      inputMode="decimal"
      className={className}
      aria-label={`${label} value`}
      value={display}
      onFocus={() => setDraft(formatValue(value, unit).replace(unit ?? '', '').trim())}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Enter') { event.preventDefault(); commit(); inputRef.current?.blur(); }
        if (event.key === 'Escape') { event.preventDefault(); setDraft(null); inputRef.current?.blur(); }
      }}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    />
  );
}
```

Notes:
- `formatValue` lives in `ParameterControl.tsx`; export it (or move it to
  `parameterFormatting.ts`) so this component can reuse it.
- The draft strips the unit suffix so the user can type a bare number.

## Step 3 — wire it into ParameterControl

In the numeric branch of `ParameterControl.tsx`, replace:

```tsx
<output htmlFor={inputId}>{formatValue(value, unit)}</output>
```

with:

```tsx
<NumericValueInput
  className="parameter-value"
  value={Number(value)}
  step={parameter.step}
  min={parameter.min}
  max={parameter.max}
  label={parameter.label}
  unit={unit}
  onCommit={(next) => {
    onBegin?.(gesture);
    try { onChange(next); } finally { onEnd?.(gesture); }
  }}
/>
```

(Use whatever the actual prop names are in your version — the gesture token is
`` `${nodeId}:${parameter.id}:${inputId}` `` and the change handler is the one
the range input calls.)

## Step 4 — CSS (append to minified styles.css)

```css
.parameter-heading .parameter-value{width:52px;background:transparent;border:1px solid transparent;border-radius:4px;padding:0 3px;font:10px ui-monospace,monospace;color:var(--ink);text-align:right;white-space:nowrap}
.parameter-heading .parameter-value:hover{border-color:var(--line)}
.parameter-heading .parameter-value:focus{border-color:var(--node-accent,var(--acid));outline:none;background:#0b0e14}
.compact .parameter-heading .parameter-value,.surface-widget .parameter-heading .parameter-value{font-size:9px;width:44px}
.expanded .parameter-heading .parameter-value{font-size:11px}
```

Match the existing `output` sizing rules (10px base, 9px compact/surface,
11px expanded) so the layout doesn't shift when swapping `<output>` for the
input.

## Step 5 — tests

- Unit: add a `ParameterControl.test.tsx` case that focuses the value input,
  types e.g. `2.567`, presses Enter, and asserts `onChange` was called with
  the clamped/snapped value inside a single begin/end gesture pair; and a case
  typing `abc` that asserts no change and the display reverts.
- E2E: `e2e/storybook.spec.ts` already locates `input[type="range"]` for
  `controls-parameter--numeric` — still fine, but any locator that assumed one
  input per parameter row must be scoped to `input[type="range"]`.
- Run (node is not on the host PATH; use Docker):

```bash
cd /opt/dev-projects/audiobrain
docker run --rm -v "$PWD":/app -w /app node:22 npx --yes vitest run src/components
docker run --rm -v "$PWD":/app -w /app node:22 npx --yes tsc --noEmit -p tsconfig.app.json
```

## videobrain reference implementation

- `src/components/parameterFormatting.ts` — `clamp`, `snapToStep`,
  `parseParameterNumber`, `formatParameterNumber`.
- `src/components/NumericValueInput.tsx` — the component.
- `src/components/NodeParameterControls.tsx` and `src/components/Inspector.tsx`
  — integration examples (gesture wrapping via `onGestureStart`/`onGestureEnd`).
- `src/components/NodeParameterControls.test.tsx` — commit/revert test cases.