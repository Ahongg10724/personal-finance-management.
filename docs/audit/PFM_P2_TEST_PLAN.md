# PFM-P2 — Account & Transaction Draft Test Plan

## Existing P2 coverage

| Test | Scenario | Expected |
|---|---|---|
| P2-T01 | Fresh v3 database | accounts and transaction_drafts stores exist |
| P2-T02 | Account create/read/update/archive | Changes persist locally; archived accounts hidden by default |
| P2-T03 | Income/expense draft | Requires active account, category ID, positive amount and matching currency |
| P2-T04 | Transfer draft | Requires distinct active source/destination accounts in same currency |
| P2-T05 | Invalid amount | Zero, negative, malformed and more than two fractional digits rejected |
| P2-T06 | Invalid currency | Unsupported currency rejected |
| P2-T07 | Archived/missing account | Draft create/update rejected |
| P2-T08 | Draft update/delete | Draft remains draft; delete removes only draft |
| P2-T09 | P1 migration preservation | Existing metadata/outbox/quarantine remain intact after v2→v3 |

## Remediation evidence mapping

| Evidence ID | Finding | Required verification |
|---|---|---|
| EV-F01 | P2-F01 | Positive integer and one/two decimal values accepted; zero, negative, malformed, separators and exponent notation rejected |
| EV-F02 | P2-F02 | ID, createdAt and status mutation rejected; allowed updates preserve record identity and count |
| EV-F03 | P2-F03 | Category contract documented; no category master implementation or schema migration in this authorization |
| EV-F04 | P2-F04 | CI executes both storage and domain test suites; failures in either suite fail CI |
| EV-F05-A | P2-F05 | fake-indexeddb database close/reopen and account/draft readback |
| EV-F05-B | P2-F05 | Real Android browser/PWA persistence lifecycle verification; separate from EV-F05-A |
| EV-F06 | P2-F06 | Injected v2→v3 migration failure preserves v2 version and all seeded v2 records |
| EV-F07 | P2-F07 | README status cross-checked against merged PRs and current remediation state |

## Category boundary

P2 requires a non-empty category ID for income and expense and prohibits category IDs for transfers. This repository does not yet contain an authoritative category master. Therefore, existence, active-state, and income/expense compatibility validation cannot be claimed as implemented.

This remediation scope permits documentation of the category contract only. Category schema, repository, lifecycle, and migration require separate Founder-approved scope.

## Verification boundary

Node tests use fake-indexeddb and validate repository persistence behavior. They are not a substitute for real Android browser/PWA lifecycle testing. EV-F05-A and EV-F05-B must be reported separately.

P2 stores draft intent only. It does not post to a ledger, create journal entries, or mutate authoritative balances.
