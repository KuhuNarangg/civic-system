const { canTransition } = require('../services/stateMachine');

describe('state machine — canTransition', () => {
  it('rejects a no-op transition', () => {
    expect(canTransition({ role: 'admin', from: 'pending', to: 'pending' }).ok).toBe(false);
  });

  it('rejects unknown statuses', () => {
    expect(canTransition({ role: 'admin', from: 'pending', to: 'bogus' }).ok).toBe(false);
    expect(canTransition({ role: 'officer', from: 'nope', to: 'in_progress' }).ok).toBe(false);
  });

  describe('officer', () => {
    it('may start work on an assigned complaint (in_review → in_progress)', () => {
      expect(
        canTransition({ role: 'officer', from: 'in_review', to: 'in_progress', isAssignee: true }).ok
      ).toBe(true);
    });

    it('cannot act when not the assignee', () => {
      expect(
        canTransition({ role: 'officer', from: 'in_review', to: 'in_progress', isAssignee: false }).ok
      ).toBe(false);
    });

    it('may pick up a reopened or escalated complaint', () => {
      expect(canTransition({ role: 'officer', from: 'reopened', to: 'in_progress', isAssignee: true }).ok).toBe(true);
      expect(canTransition({ role: 'officer', from: 'escalated', to: 'in_progress', isAssignee: true }).ok).toBe(true);
    });

    it('cannot resolve directly or reject', () => {
      expect(canTransition({ role: 'officer', from: 'in_progress', to: 'resolved', isAssignee: true }).ok).toBe(false);
      expect(canTransition({ role: 'officer', from: 'in_review', to: 'rejected', isAssignee: true }).ok).toBe(false);
    });
  });

  describe('dept_head', () => {
    it('acts department-wide without being the assignee, and may reject', () => {
      expect(canTransition({ role: 'dept_head', from: 'in_review', to: 'in_progress' }).ok).toBe(true);
      expect(canTransition({ role: 'dept_head', from: 'in_review', to: 'rejected' }).ok).toBe(true);
    });
  });

  describe('citizen', () => {
    it('may confirm or reopen only their own pending_verification complaint', () => {
      expect(canTransition({ role: 'citizen', from: 'pending_verification', to: 'resolved', isOwner: true }).ok).toBe(true);
      expect(canTransition({ role: 'citizen', from: 'pending_verification', to: 'reopened', isOwner: true }).ok).toBe(true);
    });

    it('cannot verify a complaint they do not own', () => {
      expect(canTransition({ role: 'citizen', from: 'pending_verification', to: 'resolved', isOwner: false }).ok).toBe(false);
    });

    it('cannot touch other transitions', () => {
      expect(canTransition({ role: 'citizen', from: 'in_review', to: 'in_progress', isOwner: true }).ok).toBe(false);
    });
  });

  describe('admin override', () => {
    it('may make any transition between distinct valid statuses', () => {
      expect(canTransition({ role: 'admin', from: 'pending', to: 'resolved' }).ok).toBe(true);
      expect(canTransition({ role: 'admin', from: 'in_progress', to: 'rejected' }).ok).toBe(true);
      expect(canTransition({ role: 'admin', from: 'pending', to: 'in_review' }).ok).toBe(true);
    });
  });
});
