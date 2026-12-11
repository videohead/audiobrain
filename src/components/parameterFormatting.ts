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

export function formatParameterValue(value: number, unit = ''): string {
  const number = Math.abs(value) >= 100 ? value.toFixed(0) : Number(value.toFixed(3)).toString();
  return `${number}${unit ? ` ${unit}` : ''}`;
}