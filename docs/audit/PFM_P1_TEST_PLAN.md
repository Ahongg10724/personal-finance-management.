# PFM-P1 — Local Database & Migration Test Plan

| Test | Scenario | Expected |
|---|---|---|
| P1-T01 | Open fresh database | Current schema version and all required stores exist |
| P1-T02 | Seed real v1 IndexedDB with metadata/outbox data, open v2 | Data preserved; v2 store created |
| P1-T03 | Inject migration failure | Upgrade transaction aborts; database remains v1; seeded data readable |
| P1-T04 | Save outbox command | Command durable in IndexedDB |
| P1-T05 | Retry same command ID and fingerprint | Existing record returned; no duplicate |
| P1-T06 | Reuse command ID with different fingerprint | Rejected with IDEMPOTENCY_KEY_REUSE |
| P1-T07 | IndexedDB unavailable | Open rejects with INDEXEDDB_UNAVAILABLE |
| P1-T08 | Outbox status query | Indexed status index returns expected records |

## Test boundary
These tests validate local IndexedDB schema, migration, rollback, and outbox persistence using fake-indexeddb in Node. A real Android browser/PWA persistence and lifecycle test remains required before P1 closure.
