import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ParameterControl } from './ParameterControl';
import type { ParameterDefinition } from '../graph';

afterEach(cleanup);

const frequency: ParameterDefinition = { id: 'frequency', label: 'Frequency', type: 'number', default: 0.12, min: 0, max: 8, step: 0.01 };

function renderControl(overrides: Partial<Parameters<typeof ParameterControl>[0]> = {}) {
  const onChange = vi.fn();
  const onBegin = vi.fn();
  const onEnd = vi.fn();
  render(<ParameterControl nodeId="node-1" parameter={frequency} value={0.12} onChange={onChange} onBegin={onBegin} onEnd={onEnd} {...overrides} />);
  return { onChange, onBegin, onEnd };
}

describe('ParameterControl numeric value input', () => {
  it('commits a typed numeric value clamped and snapped to the step inside one gesture', async () => {
    const user = userEvent.setup();
    const { onChange, onBegin, onEnd } = renderControl();
    const input = screen.getByRole('textbox', { name: 'Frequency value' });
    expect(input).toHaveValue('0.12');
    await user.clear(input);
    await user.type(input, '2.567{Enter}');
    expect(onChange).toHaveBeenCalledExactlyOnceWith(2.57);
    expect(onBegin).toHaveBeenCalledTimes(1);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(input).toHaveValue('0.12');
  });

  it('clamps an out-of-range typed value to the maximum', async () => {
    const user = userEvent.setup();
    const { onChange } = renderControl();
    const input = screen.getByRole('textbox', { name: 'Frequency value' });
    await user.clear(input);
    await user.type(input, '999{Enter}');
    expect(onChange).toHaveBeenCalledExactlyOnceWith(8);
  });

  it('reverts the typed value when it is unparsable and commits on blur', async () => {
    const user = userEvent.setup();
    const { onChange } = renderControl();
    const input = screen.getByRole('textbox', { name: 'Frequency value' });
    await user.clear(input);
    await user.type(input, 'abc');
    await user.tab();
    expect(onChange).not.toHaveBeenCalled();
    expect(input).toHaveValue('0.12');
    await user.clear(input);
    await user.type(input, '1.234');
    await user.tab();
    expect(onChange).toHaveBeenCalledExactlyOnceWith(1.23);
  });

  it('cancels the typed value on Escape', async () => {
    const user = userEvent.setup();
    const { onChange } = renderControl();
    const input = screen.getByRole('textbox', { name: 'Frequency value' });
    await user.clear(input);
    await user.type(input, '5{Escape}');
    expect(onChange).not.toHaveBeenCalled();
    expect(input).toHaveValue('0.12');
  });
});