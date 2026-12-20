/**
 * Payload-First Security TDD Spec Verification Tests
 * Documents the Dirty Dozen security assertions enforced by firestore.rules.
 */
export const DIRTY_DOZEN_ASSERTIONS = [
  { id: 1, name: 'Unauthenticated Read/Write', path: '/schools/sdn2_padasuka_2027', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unverified Email Admin Spoof', path: '/users/spoof_uid', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Self-Role Escalation to Kepsek', path: '/users/user_1', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Shadow Field Injection (isApproved)', path: '/schools/s1/budget_items/b1', expected: 'PERMISSION_DENIED' },
  { id: 5, name: '1.5KB Document ID Poisoning', path: '/schools/' + 'x'.repeat(1500), expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Owner UID Spoofing on Create', path: '/schools/s1', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Orphaned Budget Item Write', path: '/schools/missing/budget_items/b1', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'State Shortcutting by Non-Admin Bendahara', path: '/schools/s1', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Budget Mutation After Final Approval', path: '/schools/s1/budget_items/b1', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Cross-User PII Scraping on /users', path: '/users/other_uid', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Value Type & Length Poisoning', path: '/schools/s1/budget_items/b1', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Client Timestamp Forgery', path: '/schools/s1/budget_items/b1', expected: 'PERMISSION_DENIED' },
] as const;
