# PFM-G05-B06 — Verification Plan

**Document ID:** PFM-G05-B06-VP-001 V1.0  
**Specification:** PFM-G05-B06-SPEC-001 V1.0 (draft)  
**Authorization:** PFM-G05-B06-IA-001 V1.0 — Founder approved, Option A  
**Branch:** feat/pfm-category-master  
**Status:** Draft for contract consistency review; no harness authorized by this plan  
**Execution:** Not started

## 1. Preconditions

1. Verify the active branch is `feat/pfm-category-master`; record its head SHA and the main base SHA.
2. Confirm no PR/merge or production deployment is part of this work.
3. Confirm the harness uses a unique `pfm_g05_b06_sandbox_*` database name and explicit names for every database operation.
4. Inspect the exact transaction implementation used by the harness. It must not import an application entry point that opens the default `pfm_local` database.
5. Confirm the operation identity, fingerprint input, registry record, audit event, and synthetic domain record are defined consistently in the test fixture.
6. If the contract-to-code review identifies an unresolved semantic dependency, stop before harness creation and report the gap.

## 2. Test data and isolation

Use deterministic synthetic values only:
- One synthetic aggregate ID per operation.
- One unique operationId per independent operation.
- One fixed JSON payload per operation; for replay use the exact same payload.
- One changed payload for the fingerprint-conflict scenario.
- No user account, personal transaction, real currency balance, server request, or production identifier.

Use separate sandbox databases per scenario, or a single run-scoped database with strictly separated aggregate IDs and a documented cleanup registry. Prefer separate databases to reduce cross-scenario contamination.

## 3. Scenario execution matrix

| ID | Setup and action | Required persistent evidence | Expected result |
|---|---|---|---|
| B06-01 | Commit one domain + registry + audit transaction; suppress only the simulated caller acknowledgment; close/reopen and inspect | Exactly 1 matching domain record, 1 registry record, 1 audit event; IDs and fingerprint agree | COMMITTED |
| B06-02 | Queue all three writes then abort before transaction completion; close/reopen | No domain record, no registry entry, no audit event for the operation | NOT_COMMITTED |
| B06-03 | Replay B06-01 operationId and exact payload | Counts remain 1/1/1; returned result reference matches original | COMMITTED; no duplicate |
| B06-04 | Reuse B06-01 operationId with a changed payload | Existing records unchanged; no second event or domain mutation | FINGERPRINT_CONFLICT |
| B06-05a | Inject failure reading registry or audit after close/reopen | Persistent evidence cannot be fully evaluated | UNKNOWN; retry blocked |
| B06-05b | Create a controlled inconsistent fixture (for example, registry without its matching audit event) | Evidence disagreement is recorded without automatic repair | UNKNOWN; retry blocked |
| B06-06 | Close/reopen and verify operation/event identity fields | operationId, fingerprint, resultReference, eventId, aggregateId and sequenceNumber are stable and mutually consistent | PASS for persistence check |

## 4. Detailed verification steps

### B06-01 — Commit with lost acknowledgment
1. Create the named sandbox database and required stores.
2. Record the operationId and exact payload/fingerprint input.
3. Execute one readwrite transaction containing the synthetic domain mutation, operation registry entry, and audit event.
4. Await IndexedDB transaction `complete`; do not return the simulated acknowledgment to the caller.
5. Close the database.
6. Reopen the exact sandbox name and read all three stores.
7. Classify COMMITTED only if all required records match and cardinality is exactly one.

### B06-02 — Abort before commit
1. Create a fresh sandbox and operation identity.
2. Queue domain, registry, and audit writes in one readwrite transaction.
3. Abort before `complete`.
4. Observe the abort outcome and close the database.
5. Reopen and read all three stores.
6. Classify NOT_COMMITTED only if all three records are absent and reads succeeded.

### B06-03 — Idempotent replay
1. Use the already reconciled B06-01 operationId and exact same payload.
2. Invoke the same operation path a second time.
3. Confirm the stored result is returned/reconciled.
4. Verify no additional domain record, registry entry, or audit event exists.

### B06-04 — Fingerprint conflict
1. Reuse B06-01 operationId with a materially changed payload.
2. Capture the explicit conflict.
3. Reopen and verify all existing records are unchanged and no additional records exist.
4. Do not use numeric representation-only changes as the conflict/equivalence vector until F10-A02 is resolved.

### B06-05 — Fail-closed reconciliation
1. In a dedicated sandbox, inject a read failure or prepare a deliberately incomplete synthetic evidence set.
2. Run the reconciliation reader.
3. Confirm it returns UNKNOWN, does not retry the operation, and does not repair/delete evidence.
4. Preserve the inconsistent sandbox for review; cleanup only after evidence capture and explicit confirmation.

### B06-06 — Persistence and identity
1. Close/reopen each scenario database.
2. Verify all identity and linkage fields required by the reconciliation model.
3. Verify sequenceNumber is unique within the aggregate and eventId is stable.
4. Any missing or contradictory linkage yields UNKNOWN/FAIL, not PASS.

## 5. Evidence JSON contract

The JSON report must include:
- `benchmarkId`, `status`, `specificationVersion`, `verificationPlanVersion`.
- `environment`: userAgent, platform, online, secureContext, IndexedDB availability, timestamp.
- `scenarios`: scenario ID, status, sandbox database name, operationId, expected fingerprint metadata, observed counts, classification, and errors.
- `checks`: each AC-01 through AC-12 as boolean or NOT_APPLICABLE with a reason.
- `reconciliation`: classification, evidence completeness, and retryAllowed boolean.
- `databaseNames`: exact current-run sandbox names only.
- `executedAt`, `errors`, and `limitations`.

Do not include personal data, account data, or production database contents. The fingerprint itself may be reported only for synthetic payloads.

## 6. Application-versus-harness boundary\n\nThe current branch has repository mutation paths that write domain state, operation registry, and audit event in a coordinated IndexedDB transaction. It does not expose a dedicated operation-outcome reconciliation service/API. The harness may implement a read-only evaluator over the three persistent stores to classify the synthetic evidence as COMMITTED, NOT_COMMITTED, or UNKNOWN. This verifies the benchmark's evidence rules and storage invariants; it does not certify an application-level recovery workflow. A production-grade CT-01 reconciliation service remains a separate implementation gap and must not be silently introduced by this benchmark.\n\n## 7. Acceptance decision rules

- Overall PASS only if every applicable AC passes and all required scenarios complete.
- A scenario returning UNKNOWN is not a PASS; overall status must be FAIL or BLOCKED according to whether the test ran but evidence was ambiguous, or could not execute.
- Retry is allowed only after a proven NOT_COMMITTED classification or after a COMMITTED classification has returned the stored result. UNKNOWN always blocks retry.
- No scenario may infer commit from a caller-visible response alone; the post-reopen persistent evidence is authoritative.
- A test harness must not claim it validates the full canonical fingerprint contract while F10 schema-binding/Unicode/numeric rules are unresolved or not implemented.

## 8. Cleanup protocol

1. Download/export the complete JSON report before cleanup.
2. Show the exact database names registered by the current page session.
3. Require one explicit confirmation.
4. Delete only those exact names, one at a time.
5. Record each deletion outcome; a blocked or failed deletion remains visible as not deleted.
6. Never enumerate or delete arbitrary IndexedDB databases.

## 9. Known limitations and open gates

- Standalone CT-01/CT-02/CT-03 and F09/F10 contract documents were not found in the inspected branch documentation tree. The specification therefore uses accepted Founder decision summaries as the contract baseline; full document-level traceability remains open.
- F10-A02 typed numeric canonicalization is unresolved; numeric semantic-equivalence tests are excluded.
- Current implementation fingerprinting appears to use sorted-key JSON serialization and does not visibly bind a schema ID/version or apply full F10-A01 canonicalization. The benchmark must record this mismatch and cannot certify full fingerprint-contract compliance.
- The current operation registry stores `COMPLETED`; COMMITTED/NOT_COMMITTED/UNKNOWN are reconciliation result classifications in this plan, not claimed stored states.
- Quarantine recovery and draft deletion are excluded because no corresponding recovery contract/API or idempotent audited deletion path was verified in the inspected code.
- This is browser-session synthetic verification only; it does not establish power-loss durability, multi-device consistency, server synchronization, or production recovery.

## 10. Stop conditions

Stop before execution and report a contract gap if:
- The operation identity/fingerprint rules cannot be represented without contradicting an accepted decision.
- The harness would need to open the default database or access non-sandbox state.
- The implementation path under test cannot atomically coordinate the domain mutation, operation registry, and audit event.
- The reconciliation reader cannot distinguish COMMITTED, NOT_COMMITTED, and UNKNOWN from persistent evidence.
- A proposed test requires inventing a quarantine-recovery or ledger behavior not present in an approved contract.
