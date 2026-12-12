/**
 * Agent tools: definitions (OpenAI function-calling schema) and executor.
 * Tools read and modify the audiobrain project through the Zustand store.
 */
import type { ToolDefinition, ToolResult } from './types';
import type { ProjectStoreState } from '../store/projectStore';
import { OPERATOR_DEFINITIONS, PRESETS, getOperatorDefinition, parameterList } from '../graph';
import { PRESET_LIBRARY_ENTRIES, buildPresetGraph } from '../presets';

/** The store facade the tool executor needs. */
export interface AgentStore {
  getState(): ProjectStoreState;
}

export const toolDefinitions: ToolDefinition[] = [
  {
    type: 'function',
    function: {
      name: 'GetProject',
      description: 'Return the current project: title, all nodes (id, kind, label, params), all edges (source→target), and the selected node id. Call this before making changes so you work from the current state.',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
    },
  },
  {
    type: 'function',
    function: {
      name: 'ListOperators',
      description: 'List all available operator (node) types that can be added to the graph, with their kind, title, description, parameters, and ports.',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
    },
  },
  {
    type: 'function',
    function: {
      name: 'ListPresets',
      description: 'List available instrument presets that can be loaded.',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
    },
  },
  {
    type: 'function',
    function: {
      name: 'AddNode',
      description: 'Add a node of the given operator kind to the graph. Returns the new node id.',
      parameters: {
        type: 'object',
        properties: {
          kind: { type: 'string', description: 'Operator kind, e.g. "osc.sine", "filter.lowpass". Use ListOperators to see available kinds.' },
        },
        required: ['kind'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'RemoveNode',
      description: 'Remove a node from the graph by its id. Also removes connected edges.',
      parameters: {
        type: 'object',
        properties: { nodeId: { type: 'string' } },
        required: ['nodeId'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'SetParameter',
      description: 'Set a parameter on a node. Use GetProject to see current parameters and their values.',
      parameters: {
        type: 'object',
        properties: {
          nodeId: { type: 'string' },
          paramId: { type: 'string' },
          value: { description: 'number, string, or boolean depending on the parameter type' },
        },
        required: ['nodeId', 'paramId', 'value'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'Connect',
      description: 'Connect two ports. Provide the source node id and port id, and the target node id and port id. Use GetProject to see available ports on each node.',
      parameters: {
        type: 'object',
        properties: {
          sourceNodeId: { type: 'string' },
          sourcePortId: { type: 'string' },
          targetNodeId: { type: 'string' },
          targetPortId: { type: 'string' },
        },
        required: ['sourceNodeId', 'sourcePortId', 'targetNodeId', 'targetPortId'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'Disconnect',
      description: 'Remove an edge by its id.',
      parameters: {
        type: 'object',
        properties: { edgeId: { type: 'string' } },
        required: ['edgeId'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'SelectNode',
      description: 'Select a node in the UI by its id, or pass null to deselect.',
      parameters: {
        type: 'object',
        properties: { nodeId: { type: ['string', 'null'] } },
        required: ['nodeId'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'RenameNode',
      description: 'Rename a node. Pass an empty string to reset to the default name.',
      parameters: {
        type: 'object',
        properties: {
          nodeId: { type: 'string' },
          label: { type: 'string' },
        },
        required: ['nodeId', 'label'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'DuplicateNode',
      description: 'Duplicate a node and its parameters. Returns the new node id.',
      parameters: {
        type: 'object',
        properties: { nodeId: { type: 'string' } },
        required: ['nodeId'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'SetTitle',
      description: 'Change the project/instrument title.',
      parameters: {
        type: 'object',
        properties: { title: { type: 'string' } },
        required: ['title'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'LoadPreset',
      description: 'Load an instrument preset by its id. Use ListPresets to see available presets. This replaces the current project.',
      parameters: {
        type: 'object',
        properties: { presetId: { type: 'string' } },
        required: ['presetId'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'Undo',
      description: 'Undo the last change.',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
    },
  },
  {
    type: 'function',
    function: {
      name: 'Redo',
      description: 'Redo the last undone change.',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
    },
  },
];

/** Safely extract a string from an unknown arg field. */
function str(v: unknown, fallback = ''): string {
  if (typeof v === 'string') return v;
  if (v == null) return fallback;
  if (typeof v === 'number' || typeof v === 'boolean') return v.toString();
  return JSON.stringify(v);
}

export function executeTool(store: AgentStore, name: string, rawArgs: string | Record<string, unknown>): ToolResult | Promise<ToolResult> {
  let args: Record<string, unknown>;
  try {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- JSON.parse returns any; we validate downstream
    args = typeof rawArgs === 'string' ? (rawArgs.trim() ? JSON.parse(rawArgs) : {}) : rawArgs;
  } catch (e) {
    return { ok: false, error: `Could not parse tool arguments as JSON: ${(e as Error).message}` };
  }
  const state = store.getState();
  try {
    switch (name) {
      case 'GetProject': {
        const doc = state.document;
        const nodes = doc.nodes.map(n => {
          const def = getOperatorDefinition(n.kind);
          return {
            id: n.id,
            kind: n.kind,
            label: n.label ?? def.title,
            params: n.params,
            inputs: def.inputs.map(p => ({ id: p.id, label: p.label, type: p.type })),
            outputs: def.outputs.map(p => ({ id: p.id, label: p.label, type: p.type })),
          };
        });
        const edges = doc.edges.map(e => ({
          id: e.id,
          source: `${e.source.nodeId}.${e.source.portId}`,
          target: `${e.target.nodeId}.${e.target.portId}`,
        }));
        return { ok: true, result: { title: doc.title, id: doc.id, selection: state.selectedNodeId, nodes, edges } };
      }

      case 'ListOperators': {
        const ops = OPERATOR_DEFINITIONS.map(op => ({
          kind: op.kind,
          title: op.title,
          description: op.description,
          params: parameterList(op).map(p => ({ id: p.id, label: p.label, type: p.type, default: p.defaultValue, ...('min' in p ? { min: p.min, max: p.max, step: p.step } : {}), ...('options' in p ? { choices: p.options } : {}) })),
          inputs: op.inputs.map(p => ({ id: p.id, label: p.label, type: p.type })),
          outputs: op.outputs.map(p => ({ id: p.id, label: p.label, type: p.type })),
        }));
        return { ok: true, result: ops };
      }

      case 'ListPresets': {
        const builtIn = PRESETS.map(p => ({ id: p.id, title: p.title, source: 'built-in' }));
        const library = PRESET_LIBRARY_ENTRIES.map(e => ({ id: e.id, title: e.title, description: e.description, source: 'library' }));
        return { ok: true, result: [...builtIn, ...library] };
      }

      case 'AddNode': {
        const kind = str(args.kind);
        if (!kind) return { ok: false, error: 'kind is required.' };
        const id = state.addNode(kind);
        return id ? { ok: true, result: { message: `Added ${kind} node.`, nodeId: id } } : { ok: false, error: store.getState().error ?? `Could not add node of kind "${kind}".` };
      }

      case 'RemoveNode': {
        const nodeId = str(args.nodeId);
        if (!nodeId) return { ok: false, error: 'nodeId is required.' };
        if (!state.document.nodes.some(node => node.id === nodeId)) return { ok: false, error: `Unknown node "${nodeId}".` };
        state.deleteNode(nodeId);
        return { ok: true, result: { message: `Removed node ${nodeId}.` } };
      }

      case 'SetParameter': {
        const nodeId = str(args.nodeId);
        const paramId = str(args.paramId);
        if (!nodeId || !paramId) return { ok: false, error: 'nodeId and paramId are required.' };
        const value = args.value;
        if (typeof value !== 'number' && typeof value !== 'string' && typeof value !== 'boolean') return { ok: false, error: 'value must be a number, string, or boolean.' };
        return state.setNodeParam(nodeId, paramId, value)
          ? { ok: true, result: { message: `Set ${paramId} on ${nodeId}.` } }
          : { ok: false, error: store.getState().error ?? 'Parameter update failed.' };
      }

      case 'Connect': {
        const ok = state.connect(
          { nodeId: str(args.sourceNodeId), portId: str(args.sourcePortId) },
          { nodeId: str(args.targetNodeId), portId: str(args.targetPortId) },
        );
        return ok.valid ? { ok: true, result: { message: 'Connected.' } } : { ok: false, error: ok.message ?? 'Connection failed.' };
      }

      case 'Disconnect': {
        const edgeId = str(args.edgeId);
        if (!state.document.edges.some(edge => edge.id === edgeId)) return { ok: false, error: `Unknown edge "${edgeId}".` };
        state.disconnect(edgeId);
        return { ok: true, result: { message: 'Disconnected.' } };
      }

      case 'SelectNode': {
        const nodeId = args.nodeId == null ? null : str(args.nodeId);
        if (nodeId !== null && !state.document.nodes.some(node => node.id === nodeId)) return { ok: false, error: `Unknown node "${nodeId}".` };
        state.selectNode(nodeId);
        return { ok: true, result: { message: nodeId ? `Selected node ${nodeId}.` : 'Deselected.' } };
      }

      case 'RenameNode': {
        const nodeId = str(args.nodeId);
        if (!state.document.nodes.some(node => node.id === nodeId)) return { ok: false, error: `Unknown node "${nodeId}".` };
        state.renameNode(nodeId, str(args.label));
        return { ok: true, result: { message: 'Renamed.' } };
      }

      case 'DuplicateNode': {
        const id = state.duplicateNode(str(args.nodeId));
        return id ? { ok: true, result: { message: `Duplicated. New id: ${id}`, nodeId: id } } : { ok: false, error: store.getState().error ?? 'Duplicate failed.' };
      }

      case 'SetTitle': {
        state.setTitle(str(args.title, 'Untitled'));
        return { ok: true, result: { message: 'Title updated.' } };
      }

      case 'LoadPreset': {
        const presetId = str(args.presetId);
        // Check built-in presets first
        const builtIn = PRESETS.find(p => p.id === presetId);
        if (builtIn) {
          const result = state.importProject(builtIn);
          return result.ok ? { ok: true, result: { message: `Loaded preset "${builtIn.title}".` } } : { ok: false, error: result.error };
        }
        // Check library presets (async)
        const libEntry = PRESET_LIBRARY_ENTRIES.find(e => e.id === presetId);
        if (libEntry) {
          return buildPresetGraph(presetId).then((project): ToolResult => {
            const result = store.getState().importProject(project);
            return result.ok ? { ok: true, result: { message: `Loaded preset "${libEntry.title}".` } } : { ok: false, error: result.error };
          }).catch((e: unknown): ToolResult => ({ ok: false, error: (e as Error).message }));
        }
        return { ok: false, error: `Unknown preset "${presetId}". Use ListPresets.` };
      }

      case 'Undo': {
        state.undo();
        return { ok: true, result: { message: 'Undone.' } };
      }

      case 'Redo': {
        state.redo();
        return { ok: true, result: { message: 'Redone.' } };
      }

      default:
        return { ok: false, error: `Unknown tool: ${name}` };
    }
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
