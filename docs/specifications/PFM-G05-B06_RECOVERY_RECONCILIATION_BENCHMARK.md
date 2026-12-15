# PFM-G05-B06 — Recovery & Reconciliation Benchmark

**Document ID:** PFM-G05-B06-SPEC-001 V1.0  
**Authorization:** PFM-G05-B06-IA-001 V1.0 — Founder approved, Option A  
**Branch:** feat/pfm-category-master  
**Status:** Draft for contract consistency review; not a harness authorization  
**Execution:** Not started

## 1. Objective

Verify, using synthetic isolated IndexedDB data, that an operation whose caller-visible outcome is uncertain can be reconciled from durable local state before any retry; that a retry with the same operation identity and same payload does not duplicate the mutation or audit event; and that reuse of an operation identity with a different payload is rejected.

This benchmark is a bounded browser-session verification. It is not a ledger/posting benchmark and does not establish multi-device or distributed commit guarantees.

## 2. Governing contract baseline

This specification carries forward the accepted Founder decisions for:
- **CT-01 Draft Lifecycle Reconciliation:** controlled lifecycle; Draft may transition to Confirmed or Cancelled; Confirmed and Cancelled are terminal; replacement is a new Draft linked to its origin; operationId is unique and permanent; identical operationId/payload replays the prior result; Unknown requires persistent-state reconciliation before retry; changed payload under the same operationId is a conflict.
- **CT-02 Audit Trail Storage:** append-only `transaction_audit_events`; stable event/operation identity; integrity, schema, ordering and relation evidence; critical mutation fails closed if audit cannot be committed; verification includes persistence, rollback, idempotency, ordering and immutability.
- **CT-03 Atomicity Boundary:** domain mutation, operation registry and audit event commit in one coordinated IndexedDB transaction; no external/network work inside that transaction; success is reported only after IndexedDB transaction `complete`; Unknown must be reconciled before retry.
- **F09/F10 reconciliation and fingerprint decisions:** reconciliation outcomes are COMMITTED, NOT_COMMITTED or UNKNOWN; UNKNOWN is fail-closed; pending/unknown identity cannot be discarded; canonical decision payload is distinct from resolution envelope; fingerprint binds payload to schema identity/version; canonicalization is deterministic. F10-A01 requires NFC/UTF-8, pinned Unicode version, preserving case and diacritics, and no global NFKC. Typed numeric canonicalization remains unresolved and is excluded from equivalence assertions in this benchmark.

The above are governing decision baselines carried from Founder decisions. The corresponding standalone CT/F09/F10 contract documents are not present in the inspected branch documentation directory; therefore this file records the decision baseline but does not claim that the full contract document set has been reconciled or locked. The current application code also does not expose a dedicated reconciliation service/API. Any COMMITTED/NOT_COMMITTED/UNKNOWN classification in this benchmark is therefore a benchmark-level evidence evaluator, not proof that the application already implements the complete CT-01/F09 reconciliation workflow.

## 3. Scope

Included:
1. A committed operation with a deliberately withheld caller acknowledgment, followed by persistent-state reconciliation.
2. A transaction aborted before commit, followed by persistent-state reconciliation.
3. Same-operationId, same-payload replay.
4. Same-operationId, changed-payload conflict.
5. Cross-store consistency among the synthetic domain record, operation registry, and audit event.
6. Close/reopen persistence verification.
7. Fail-closed classification when persistent evidence is missing, contradictory, or cannot be read.

Excluded:
- Production or `pfm_local` access.
- Real transaction confirmation/cancellation lifecycle, replacement chains, ledger posting, balances, or outbox dispatch.
- Network synchronization, multi-device coordination, server authority, or distributed transactions.
- Physical power-loss testing or browser-process termination guarantees.
- Numeric-equivalence fingerprint tests pending F10-A02 resolution.
- Claims of cryptographic tamper-proof audit integrity.
- Quarantine recovery or user-facing recovery workflows unless a separately approved and implemented contract/API is identified.

## 4. Isolation and safety

- Every run uses a unique database name beginning `pfm_g05_b06_sandbox_`.
- The harness must use explicit database names for every open/read/write/delete operation.
- It must never open, enumerate, modify, migrate, or delete `pfm_local` or any other application database.
- No production configuration, Worker routing, or deployment settings may be changed.
- No unbounded writes, quota exhaustion, or memory exhaustion.
- Cleanup is limited to exact database names created by the current page session and requires explicit operator confirmation.
- If database identity cannot be proven to match the current-run prefix and registry, cleanup is blocked.
- Any uncertain or contradictory state is UNKNOWN/FAIL-CLOSED, never silently treated as success or safe-to-retry.

## 5. Reconciliation model

The harness records the intended operation identity and exact submitted payload before invoking the synthetic operation. After the simulated caller acknowledgment is withheld or the transaction aborts, it closes and reopens the sandbox database and inspects the domain store, operation registry, and audit store.

Classification:
- **COMMITTED:** exactly one matching domain mutation, exactly one matching operation-registry entry with the expected operationId and payload fingerprint, and exactly one related audit event are durably present and mutually consistent.
- **NOT_COMMITTED:** after successful reopen/read, no mutation, registry entry, or audit event for the operation is present, and the transaction is known to have aborted before commit.
- **UNKNOWN:** database cannot be reopened/read, evidence is incomplete or contradictory, identity/fingerprint cannot be verified, or any store disagrees. UNKNOWN blocks retry and requires further investigation.

A caller-visible timeout/withheld acknowledgment alone is not evidence of NOT_COMMITTED. A transaction abort alone is not sufficient if the post-abort persistent read cannot be completed.

## 6. Scenarios

### B06-01 — Commit completed, acknowledgment withheld
Execute one synthetic operation in a single readwrite transaction across domain, operation-registry, and audit stores. Allow the transaction to complete, but deliberately suppress the simulated caller acknowledgment. Close/reopen and reconcile. Expected: COMMITTED; one domain mutation, one registry entry, one audit event.

### B06-02 — Abort before commit
Queue the synthetic domain mutation, registry entry, and audit event in one transaction, then abort before completion. Close/reopen and reconcile. Expected: NOT_COMMITTED only when all three stores prove absence. No partial record may remain.

### B06-03 — Same identity and same payload retry
After B06-01 has reconciled COMMITTED, submit the exact same operationId and byte-for-byte-equivalent JSON payload again. Expected: prior result is returned/reconciled; domain mutation and audit event counts remain exactly one.

### B06-04 — Same identity, changed payload
Reuse an existing operationId with a materially changed payload. Expected: explicit fingerprint conflict; no domain, registry, or audit mutation is added.

### B06-05 — Contradictory or unavailable evidence
Use controlled synthetic fixtures to make the reconciliation reader encounter incomplete or contradictory evidence, or an injected read failure. Expected: UNKNOWN; retry is blocked. Do not repair or overwrite evidence automatically.

### B06-06 — Close/reopen and identity consistency
Verify operationId, stored fingerprint, result reference, eventId, aggregateId, sequenceNumber, and related operation identity remain consistent after close/reopen. Expected: persistent evidence matches the scenario classification.

## 7. Acceptance criteria

- AC-01: all database names are unique and match `pfm_g05_b06_sandbox_*`.
- AC-02: no database open path omits the explicit sandbox name; no code path targets `pfm_local`.
- AC-03: COMMITTED requires matching domain, registry, and audit evidence after reopen.
- AC-04: NOT_COMMITTED requires successful persistent inspection proving absence of all three records after a known pre-commit abort.
- AC-05: incomplete, contradictory, or unavailable evidence produces UNKNOWN and blocks retry.
- AC-06: same operationId + identical payload does not create a duplicate mutation, registry entry, or audit event.
- AC-07: same operationId + changed payload is rejected without changing persistent state.
- AC-08: domain mutation, operation registry, and audit event are all-or-nothing in the synthetic transaction.
- AC-09: close/reopen preserves the evidence required for classification.
- AC-10: report contains per-scenario results, operation IDs, fingerprints, counts, evidence, errors, environment, timestamps, and explicit limitations.
- AC-11: cleanup is restricted to current-session sandbox names and requires confirmation.
- AC-12: any failed or ambiguous criterion prevents overall PASS.

## 8. Implementation alignment findings to carry into review

The inspected branch implementation currently uses JSON serialization of recursively key-sorted objects for its operation fingerprint. The inspected category and draft mutation paths store an operation-registry record with `outcomeState: "COMPLETED"`, a result reference, and an audit event in the same transaction. These are implementation observations, not proof of full F10 compliance. The inspected code does not expose an application-level operation-outcome reconciliation API; the benchmark can inspect persistent records and apply the agreed classification rules, but must not describe that evaluator as a shipped recovery feature.

Before harness design is approved, the consistency review must resolve or explicitly bound:
- Current fingerprint construction does not visibly include a schema ID/version in the fingerprint input.
- Current fingerprint construction does not visibly apply the accepted F10-A01 Unicode NFC/UTF-8 canonicalization rules to the full payload.
- Typed numeric canonicalization remains pending; B06 must not assert semantic equivalence for numeric representations.
- Current registry writes `COMPLETED`; COMMITTED/NOT_COMMITTED/UNKNOWN are proposed here as reconciliation classifications, not assumed stored registry states.
- The inspected implementation has no demonstrated public recovery API for quarantine records; quarantine recovery is excluded from this B06 benchmark.
- Current draft deletion path is not shown to use the same operation-registry/audit transaction; draft deletion is excluded.

No code changes are authorized by this specification itself. Any mismatch must be recorded, not silently patched by the benchmark harness.
