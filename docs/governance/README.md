# Governance Register

This directory records project decisions, bounded implementation authorizations, verification evidence, and closure records.

## Status vocabulary
- Proposed: under review.
- Accepted baseline: accepted for design evaluation; not necessarily locked.
- Locked: formally finalized and controlled.
- Authorized for implementation: explicit permission for a bounded scope.
- Verified: evidence demonstrates the stated acceptance criteria.
- Closed: required verification and Founder disposition are complete.

## Control rules
1. Every repository-changing operation must map to a Founder Decision ID and Authorization ID.
2. Authorization binds repository, branch, paths, actions, executor, validity, and base commit.
3. Scope expansion requires a new or amended authorization.
4. The executor does not independently verify their own work.
5. Unknown outcomes are reconciled before retry; no blind retry.
6. No merge to `main` is implied by creating a branch or pull request.
