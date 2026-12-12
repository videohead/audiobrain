import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { OPERATOR_DEFINITIONS, PRESETS, getOperatorDefinition, parameterList } from '../graph';
import { createProjectStore } from '../store/projectStore';
import { executeTool } from './tools';

let store: ReturnType<typeof createProjectStore>;
beforeEach(() => { store = createProjectStore({ storage: null }); });
afterEach(() => store.dispose());

describe('agent tools with the shared project store', () => {
  it('lists catalog parameters and reports the current selection', async () => {
    const node = store.getState().document.nodes[0]!;
    store.getState().selectNode(node.id);
    const project = executeTool(store, 'GetProject', {});
    expect(project).toMatchObject({ ok: true, result: { selection: node.id } });
    const operators = await executeTool(store, 'ListOperators', {});
    const operator = OPERATOR_DEFINITIONS.find(item => parameterList(item).length > 0)!;
    const parameter = parameterList(operator)[0]!;
    if (!operators.ok || !Array.isArray(operators.result)) throw new Error('Expected operator list');
    const listed: unknown = operators.result.find((item: unknown) => typeof item === 'object' && item !== null && 'kind' in item && item.kind === operator.kind);
    if (typeof listed !== 'object' || listed === null || !('params' in listed) || !Array.isArray(listed.params)) throw new Error('Expected operator parameters');
    const entry: unknown = listed.params.find((item: unknown) => typeof item === 'object' && item !== null && 'id' in item && item.id === parameter.id);
    expect(entry).toMatchObject({ id: parameter.id, default: parameter.defaultValue });
  });

  it('reports invalid parameter changes and rejected connections', () => {
    expect(executeTool(store, 'SetParameter', { nodeId: 'missing', paramId: 'missing', value: 1 })).toMatchObject({ ok: false });
    expect(executeTool(store, 'Connect', {
      sourceNodeId: 'missing', sourcePortId: 'out', targetNodeId: 'missing', targetPortId: 'in',
    })).toMatchObject({ ok: false });
    expect(executeTool(store, 'RemoveNode', { nodeId: 'missing' })).toMatchObject({ ok: false });
  });

  it('updates a parameter and loads a preset through the shared store', async () => {
    const node = store.getState().document.nodes.find(item =>
      parameterList(getOperatorDefinition(item.kind)).some(parameter => parameter.type === 'number'),
    )!;
    const parameter = parameterList(getOperatorDefinition(node.kind)).find(item => item.type === 'number')!;
    expect(await executeTool(store, 'SetParameter', { nodeId: node.id, paramId: parameter.id, value: parameter.defaultValue })).toMatchObject({ ok: true });
    expect(await executeTool(store, 'LoadPreset', { presetId: PRESETS[0]!.id })).toMatchObject({ ok: true });
    expect(store.getState().document.id).toBe(PRESETS[0]!.id);
  });
});
