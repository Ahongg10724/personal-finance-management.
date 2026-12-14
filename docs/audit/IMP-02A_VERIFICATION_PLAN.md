# IMP-02A Verification Plan

**Document ID:** PFM-IMP-02A-VER-001  
**Branch:** feat/pfm-category-master  
**Authorization:** PFM-IMP-IA-002 V1.0  
**Base commit:** c944dced27d62039c776940711f1b4be0f280524  
**Status:** Planned / automated tests added; execution evidence pending.

## 1. Verification status semantics

- NOT RUN: no execution evidence.
- PASS: test executed and expected result observed.
- FAIL: test executed and expected result not observed.
- BLOCKED: execution could not be completed.
- NOT APPLICABLE: formally justified and approved.

Presence of a test in source code is not evidence that it passed. CI status, test logs, device records, and migration evidence must be retained.

## 2. Implementation test inventory

The following 20 test functions are newly added in this branch. They are implementation tests and must not be represented as the original historical 35 scenarios.

| Test ID | Test file / behavior | Expected result | Evidence | Status |
|---|---|---|---|---|
| IMP02A-IT-01 | categories.test.js — approved system catalog | Exactly 12 deterministic system categories | CI log | NOT RUN |
| IMP02A-IT-02 | categories.test.js — create and normalize | User category has normalized identity | CI log | NOT RUN |
| IMP02A-IT-03 | categories.test.js — uniqueness | Archived name remains reserved; different type may reuse name | CI log | NOT RUN |
| IMP02A-IT-04 | categories.test.js — hierarchy | Same-type one-level parent only | CI log | NOT RUN |
| IMP02A-IT-05 | categories.test.js — controlled child re-parenting | Active same-type root only; one-level hierarchy preserved | CI log | NOT RUN |\n| IMP02A-IT-05 | categories.test.js — system governance | System category mutation rejected | CI log | NOT RUN |
| IMP02A-IT-06 | categories.test.js — rename history | Rename increments version and writes history | CI log | NOT RUN |
| IMP02A-IT-07 | categories.test.js — cascade archive | Active children archived in same group | CI log | NOT RUN |
| IMP02A-IT-08 | categories.test.js — selective restore | Only selected children restored | CI log | NOT RUN |
| IMP02A-IT-09 | categories.test.js — archived-name reservation | Name cannot be reused; original restores | CI log | NOT RUN |
| IMP02A-IT-10 | categories.test.js — idempotency | Same operation returns original result; changed payload conflicts | CI log | NOT RUN |
| IMP02A-IT-11 | categories.test.js — audit ordering | Per-aggregate sequence increments | CI log | NOT RUN |
| IMP02A-IT-12 | category-migration.test.js — unresolved legacy ref | Draft preserved and quarantine companion created | CI log | NOT RUN |
| IMP02A-IT-13 | category-migration.test.js — migration rollback | Failed v3→v4 leaves v3 usable | CI log | NOT RUN |
| IMP02A-IT-14 | category-draft-integrity.test.js — category snapshot | Draft stores category identity/type/name/version snapshot | CI log | NOT RUN |
| IMP02A-IT-15 | category-draft-integrity.test.js — invalid category | Invalid/inactive category blocks draft mutation | CI log | NOT RUN |
| IMP02A-IT-16 | category-draft-integrity.test.js — account atomic validation | Inactive account blocks draft mutation | CI log | NOT RUN |
| IMP02A-IT-17 | category-draft-integrity.test.js — snapshot refresh | Rename preserves old snapshot; explicit reselection refreshes it | CI log | NOT RUN |
| IMP02A-IT-18 | category-draft-integrity.test.js — operation reconciliation | Exact retry returns prior draft; fingerprint conflict rejected | CI log | NOT RUN |
| IMP02A-IT-19 | category-draft-integrity.test.js — transfer | Transfer draft remains category-free | CI log | NOT RUN |

## 3. Required coverage areas

All original 13 coverage areas remain mandatory:
1. Identity and uniqueness.
2. System category governance.
3. Parent-child hierarchy.
4. Cascade archive and rollback.
5. Selective restore and restore collision.
6. Rename and name history.
7. Draft snapshot.
8. Atomic draft/category validation.
9. Operation idempotency and fingerprint conflict.
10. Audit ordering and integrity.
11. Legacy reconciliation and quarantine.
12. Migration rollback.
13. Android lifecycle and concurrency.

The current 20 implementation tests do not yet cover all details in these areas. In particular, explicit cascade rollback injection, quarantine recovery/rejection/retry, audit tamper/integrity verification, and Android lifecycle/concurrency remain outstanding.

## 4. Original AC/test matrix recovery

Historical records report:
- 22 Acceptance Criteria.
- 35 test scenarios.
- Test execution not performed at the time of that record.

The individual original AC and T01–T35 definitions are not currently present in the implementation source set. Do not infer or recreate them as originals. F-01 remains OPEN until the source artifact is recovered and every AC is mapped to test case, expected result, evidence, and execution status.

## 5. Android real-device verification

Execute on a real Android device using Chrome and installed PWA:
- v3→v4 upgrade with representative user data.
- Refresh, close/reopen, and persistence.
- Two-tab duplicate create and stale update.
- Parent archive versus child update.
- Parent restore versus concurrent archive.
- Registry and audit consistency after success, abort, and retry.
- Offline behavior.
- Blocked upgrade with another tab holding the database.
- Low-storage and low-memory migration behavior.

Capture device model, Android version, Chrome version, app build/commit, database fixture, steps, expected/actual result, timestamp, and screenshots/logs. No Android test is claimed executed by this document.

## 6. Migration capacity benchmark

G-05 uses evidence-based capacity. Test small, normal, and large representative datasets; valid and unresolved category references; quarantine volume; low storage; low memory; blocked tabs; request failure; and transaction abort. Numeric maximum capacity is not set until benchmark evidence is available.

## 7. Release gates

- Automated test suite passes.
- Existing P1/P2 tests remain passing.
- Migration rollback verified from populated v3 database.
- No user draft or source category ID is lost.
- Operation idempotency and fingerprint conflict verified.
- Atomic category/draft/registry/audit behavior verified.
- Android real-device tests pass.
- Capacity benchmark disposition recorded.
- Original 22 AC/35 test matrix reconciled (F-01).
- Independent review and Founder acceptance completed.

**No merge to main is authorized by this plan.**
