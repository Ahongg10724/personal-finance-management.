# PFM-G05-B05 — Blocked Tabs, Migration Failure & Transaction Abort Benchmark

**Document ID:** PFM-G05-B05-SPEC-001 V1.0  
**Authorization:** PFM-G05-B05-IA-001 V1.0 — Founder approved, Option A  
**Branch:** feat/pfm-category-master  
**Status:** Authorized for isolated sandbox implementation

## 1. Objective
Verify IndexedDB upgrade blocking, recovery after a blocking connection closes, atomic rollback of an aborted schema upgrade, and atomicity of a multi-store transaction.

## 2. Safety boundary
- Create only uniquely named databases with prefix `pfm_g05_b05_sandbox_`.
- Never open, enumerate, modify, or delete `pfm_local` or any other application database.
- Use synthetic records only; no personal or production data.
- Keep each scenario isolated with its own database name.
- Cleanup may delete only exact database names created by the current run, after explicit confirmation.
- Do not alter Production, main, Worker configuration, or deploy settings.
- Report BLOCKED/FAIL on unexpected states; never convert an unverified condition into PASS.

## 3. Scenarios
1. **Blocked upgrade:** hold a v3 connection open in the same page, request v4, observe `blocked`, close the held connection, then verify upgrade completion.
2. **Migration failure:** use the application's `openDatabase` migration hook to abort the v3→v4 upgrade in the sandbox. Verify the open rejects, the database remains v3, and the original synthetic draft remains readable.
3. **Transaction abort:** write to two stores in one readwrite transaction, deliberately abort after queued writes, and verify neither store contains a committed record.
4. **Reopen/recovery:** reopen the v3 fixture after the aborted upgrade and verify it remains readable. The successful blocked-upgrade scenario separately verifies v4 reopen.

## 4. Acceptance criteria
- AC-01: blocked upgrade event is observed while the v3 connection remains open.
- AC-02: closing the blocking connection allows the v4 upgrade to complete.
- AC-03: injected migration abort rejects and leaves schema version at v3.
- AC-04: original synthetic source record remains intact after migration abort.
- AC-05: deliberate multi-store transaction abort leaves both stores unchanged.
- AC-06: close/reopen checks verify the expected schema version and records.
- AC-07: JSON report includes scenario outcomes, errors, database names, environment, and limitations.
- AC-08: all database names are current-run sandbox names; cleanup is restricted to the exact created-name registry and requires confirmation.

## 5. Interpretation and limitations
This benchmark tests controlled IndexedDB browser behavior and the application's migration hook in an isolated synthetic environment. It does not prove all device/browser failure modes, power-loss durability, cross-device synchronization, or production recovery. The blocked-tab scenario uses two connections in one page to deterministically exercise IndexedDB's blocked-upgrade behavior; it is not a multi-device test.

## 6. Deliverables
- Isolated B05 harness page and module.
- JSON evidence from the user's browser.
- Assessment against AC-01..AC-08.
- No PR, merge, or Production changes.
