import { APPLICATION_WORKFLOW, COMPLAINT_WORKFLOW, FAULT_WORKFLOW, LEAVE_WORKFLOW } from '../../modules/settings/domain/setting.registry';
import { availableTransitions, checkTransition, isFinalState, isTransitionDefined, validateWorkflow } from './workflow';

const student = { permissions: ['complaints:create'], isOwner: true };
const warden = { permissions: ['complaints:manage'], isOwner: false };

describe('workflow', () => {
  it('default workflows are valid', () => {
    expect(validateWorkflow(COMPLAINT_WORKFLOW)).toBe(null);
    expect(validateWorkflow(FAULT_WORKFLOW)).toBe(null);
  });

  it('rejects broken definitions', () => {
    expect(validateWorkflow({ initial: 'a', defaultPermission: 'x', states: { a: { label: 'A', transitions: [{ to: 'zzz' }] } } })).toContain('unknown state');
    expect(validateWorkflow({ initial: 'missing', defaultPermission: 'x', states: {} })).toContain('not defined');
    expect(validateWorkflow(null)).toContain('object');
  });

  it('lets staff move a new complaint forward but not the student', () => {
    expect(checkTransition(COMPLAINT_WORKFLOW as any, 'new', 'acknowledged', warden).ok).toBe(true);
    expect(checkTransition(COMPLAINT_WORKFLOW as any, 'new', 'acknowledged', student).ok).toBe(false);
  });

  it('lets the owner close or reopen a resolved complaint', () => {
    expect(checkTransition(COMPLAINT_WORKFLOW as any, 'resolved', 'closed', student).ok).toBe(true);
    expect(checkTransition(COMPLAINT_WORKFLOW as any, 'resolved', 'reopened', student).ok).toBe(true);
  });

  it('blocks impossible moves', () => {
    expect(checkTransition(COMPLAINT_WORKFLOW as any, 'new', 'closed', warden).ok).toBe(false);
    expect(checkTransition(COMPLAINT_WORKFLOW as any, 'closed', 'new', warden).ok).toBe(false);
  });

  it('lists only the transitions an actor may perform', () => {
    expect(availableTransitions(COMPLAINT_WORKFLOW as any, 'resolved', student).map((t) => t.to)).toEqual(['closed', 'reopened']);
    expect(availableTransitions(COMPLAINT_WORKFLOW as any, 'new', student)).toEqual([]);
  });

  it('knows final states', () => {
    expect(isFinalState(COMPLAINT_WORKFLOW as any, 'closed')).toBe(true);
    expect(isFinalState(COMPLAINT_WORKFLOW as any, 'new')).toBe(false);
  });
});

describe('application and leave workflows', () => {
  const officer = { permissions: ['bookings:manage'], isOwner: false };
  const owner = { permissions: ['bookings:create'], isOwner: true };

  it('are valid', () => {
    expect(validateWorkflow(APPLICATION_WORKFLOW)).toBe(null);
    expect(validateWorkflow(LEAVE_WORKFLOW)).toBe(null);
  });
  it('let the student cancel or accept, but only staff review', () => {
    expect(checkTransition(APPLICATION_WORKFLOW as any, 'submitted', 'cancelled', owner).ok).toBe(true);
    expect(checkTransition(APPLICATION_WORKFLOW as any, 'submitted', 'under_review', owner).ok).toBe(false);
    expect(checkTransition(APPLICATION_WORKFLOW as any, 'submitted', 'under_review', officer).ok).toBe(true);
    expect(checkTransition(APPLICATION_WORKFLOW as any, 'offered', 'accepted', owner).ok).toBe(true);
  });
  it('allow system moves that staff cannot make by hand', () => {
    expect(isTransitionDefined(APPLICATION_WORKFLOW as any, 'offered', 'expired')).toBe(true);
    expect(isTransitionDefined(APPLICATION_WORKFLOW as any, 'waitlisted', 'offered')).toBe(true);
    expect(isTransitionDefined(APPLICATION_WORKFLOW as any, 'rejected', 'offered')).toBe(false);
  });
  it('finish in final states', () => {
    expect(isFinalState(APPLICATION_WORKFLOW as any, 'confirmed')).toBe(true);
    expect(isFinalState(LEAVE_WORKFLOW as any, 'returned')).toBe(true);
    expect(checkTransition(LEAVE_WORKFLOW as any, 'pending', 'approved', { permissions: ['leave:manage'], isOwner: false }).ok).toBe(true);
    expect(checkTransition(LEAVE_WORKFLOW as any, 'pending', 'approved', { permissions: [], isOwner: true }).ok).toBe(false);
  });
});
