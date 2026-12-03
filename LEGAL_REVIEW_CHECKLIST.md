# Legal review checklist

The policies in `src/content/policies.ts` are written to describe what the app actually does, but they have not been reviewed by a lawyer. Before launch, a qualified professional should confirm or replace the following. These are the deliberate gaps, not an exhaustive review.

## Operator identity

- [ ] Legal name of the person or company operating Universal Chat Area.
- [ ] Registered address or country of establishment.
- [ ] A contact route that is not only the in-app Support Center (for example a monitored e-mail address).
- [ ] Whether a Data Protection Officer or EU/UK representative is required.

## Terms of Service

- [ ] Governing law and the courts that hear disputes.
- [ ] Liability limits, disclaimers and indemnities permitted in the operator's jurisdiction.
- [ ] Age limit (the current text assumes users can form a binding contract).
- [ ] Rules for suspension, termination and appeals.
- [ ] Whether paid features, refunds or consumer rights apply (the app is currently free).

## Privacy Policy

- [ ] Lawful basis for each processing purpose in the operator's jurisdiction (GDPR, UK GDPR, India DPDP, CCPA, etc.).
- [ ] Whether the operator is a controller or processor for each record.
- [ ] Retention periods for reports, support tickets, moderation actions and policy acceptances (currently described as kept while the account exists and as needed afterwards).
- [ ] International transfer mechanism for Google, Supabase and Vercel.
- [ ] The exact identity and contact details of each processor, and whether a data processing agreement is in place.
- [ ] Cookie/tracking disclosure (the app uses a session cookie; confirm no analytics tags have been added).
- [ ] The rights available to users and the response deadline in each market.

## Daily deletion

- [ ] Whether a fixed daily deletion is acceptable for the intended markets and use cases.
- [ ] Whether the policy accurately describes backups (messages may remain in provider backups after deletion).
- [ ] Whether reports that preserve a copy of a message need extra notice or consent.

## Safety and moderation

- [ ] Who is legally responsible for user reports and how quickly they must be handled.
- [ ] The process for law-enforcement requests.
- [ ] Whether the moderation actions recorded in `moderation_actions` are sufficient evidence.
- [ ] Emergency and child-safety escalation wording.

## Accessibility and consumer information

- [ ] Any mandatory trader/consumer information for the operator's jurisdiction.
- [ ] Accessibility statement if required.
- [ ] Complaints procedure.

## After the review

1. Update `src/content/policies.ts` and `server/policy/versions.ts` to the same new version string (a test enforces this).
2. Users will be asked to accept the new version before chatting again.
3. Keep a copy of the reviewed version and the date it took effect.
