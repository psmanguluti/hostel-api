import { hasPermission } from '../auth/permissions';

/**
 * Configurable status workflow. Definitions are stored as settings (e.g. "complaints.workflow")
 * so administrators can change states, transitions and who may perform them without code changes.
 */
export interface WorkflowTransition {
  to: string;
  /** Permission needed to perform this transition. Defaults to definition.defaultPermission. */
  permission?: string;
  /** The record's owner (e.g. the student who lodged it) may perform this transition. */
  allowOwner?: boolean;
  /** A note must be supplied with this transition. */
  requireNote?: boolean;
}
export interface WorkflowState {
  label: string;
  final?: boolean;
  transitions: WorkflowTransition[];
}
export interface WorkflowDefinition {
  initial: string;
  defaultPermission: string;
  states: Record<string, WorkflowState>;
}
export interface WorkflowActor {
  permissions: string[];
  isOwner: boolean;
}

/** Returns an error message, or null when the definition is valid. */
export function validateWorkflow(def: any): string | null {
  if (!def || typeof def !== 'object') return 'Workflow must be an object';
  if (typeof def.initial !== 'string') return 'Workflow needs an "initial" state';
  if (typeof def.defaultPermission !== 'string') return 'Workflow needs a "defaultPermission"';
  if (!def.states || typeof def.states !== 'object') return 'Workflow needs "states"';
  if (!def.states[def.initial]) return `Initial state "${def.initial}" is not defined`;
  for (const [name, state] of Object.entries<any>(def.states)) {
    if (typeof state.label !== 'string') return `State "${name}" needs a label`;
    if (!Array.isArray(state.transitions)) return `State "${name}" needs a transitions array`;
    for (const t of state.transitions) {
      if (!def.states[t.to]) return `State "${name}" has a transition to unknown state "${t.to}"`;
    }
  }
  return null;
}

export function isFinalState(def: WorkflowDefinition, state: string): boolean {
  return !!def.states[state]?.final;
}

export function availableTransitions(
  def: WorkflowDefinition,
  from: string,
  actor: WorkflowActor,
): WorkflowTransition[] {
  const state = def.states[from];
  if (!state) return [];
  return state.transitions.filter(
    (t) =>
      (t.allowOwner && actor.isOwner) ||
      hasPermission(actor.permissions, t.permission ?? def.defaultPermission),
  );
}

export type TransitionCheck =
  | { ok: true; transition: WorkflowTransition }
  | { ok: false; reason: string };

export function checkTransition(
  def: WorkflowDefinition,
  from: string,
  to: string,
  actor: WorkflowActor,
): TransitionCheck {
  const state = def.states[from];
  if (!state) return { ok: false, reason: `Unknown current state "${from}"` };
  const defined = state.transitions.find((t) => t.to === to);
  if (!defined) return { ok: false, reason: `Cannot move from "${from}" to "${to}"` };
  const allowed =
    (defined.allowOwner && actor.isOwner) ||
    hasPermission(actor.permissions, defined.permission ?? def.defaultPermission);
  if (!allowed) return { ok: false, reason: 'You are not allowed to make this change' };
  return { ok: true, transition: defined };
}

/** True when the definition contains the move (ignores who performs it; used for system actions). */
export function isTransitionDefined(def: WorkflowDefinition, from: string, to: string): boolean {
  return !!def.states[from]?.transitions.some((t) => t.to === to);
}
