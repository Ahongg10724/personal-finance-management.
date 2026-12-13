# PFM-P2 — Account & Transaction Draft Test Plan

| Test | Scenario | Expected |
|---|---|---|
| P2-T01 | Fresh v3 database | accounts and transaction_drafts stores exist |
| P2-T02 | Account create/read/update/archive | Changes persist locally; archived accounts hidden by default |
| P2-T03 | Income/expense draft | Requires active account, category, positive amount and matching currency |
| P2-T04 | Transfer draft | Requires distinct active source/destination accounts in same currency |
| P2-T05 | Invalid amount | Zero, negative, malformed and >2 fractional digits rejected |
| P2-T06 | Invalid currency | Unsupported currency rejected |
| P2-T07 | Archived/missing account | Draft create/update rejected |
| P2-T08 | Draft update/delete | Draft remains draft; delete removes only draft |
| P2-T09 | P1 migration preservation | Existing metadata/outbox/quarantine remain intact after v2→v3 |

## Verification boundary
Node tests use fake-indexeddb and validate repository persistence behavior. They are not a substitute for real Android browser/PWA lifecycle testing. P2 does not post to a ledger or mutate balances.
