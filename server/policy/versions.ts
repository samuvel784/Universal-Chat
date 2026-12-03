/**
 * Single source of truth for the policy bundle the server requires users to accept.
 * The frontend content in src/content/policies.ts must carry the same version
 * (enforced by tests/web/policyVersion.test.ts).
 */
export const POLICY_VERSION = '2026-11-28';

export const POLICY_DOCUMENTS = [
  { id: 'terms', title: 'Terms of Service' },
  { id: 'privacy', title: 'Privacy Policy' },
  { id: 'daily-deletion', title: 'Daily Chat Deletion Policy' },
  { id: 'community-guidelines', title: 'Community Guidelines' },
  { id: 'safety', title: 'User Safety Guidelines' },
] as const;

export type PolicyDocumentId = (typeof POLICY_DOCUMENTS)[number]['id'];
export const POLICY_DOCUMENT_IDS: readonly PolicyDocumentId[] = POLICY_DOCUMENTS.map((d) => d.id);
