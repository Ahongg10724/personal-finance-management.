# Contributing to PFM

## Required change metadata
Every change must identify:
- Founder Decision ID
- Authorization ID
- target branch and exact paths
- scope and exclusions
- risk assessment
- test evidence
- independent verification status

## Workflow
1. Work on a feature branch, never directly on `main`.
2. Keep each pull request within one bounded authorization.
3. Run repository checks and relevant tests.
4. Include evidence and known limitations in the pull request.
5. Do not merge until required review and checks are satisfied.
6. If authorization is revoked, stop at a safe point and report partial state.

## Financial integrity
Never hard-delete posted financial history, use floating-point for money, or silently resolve ledger conflicts.
