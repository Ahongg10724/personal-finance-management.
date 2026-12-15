# PFM-G05-B06 — Contract Consistency Review

**Document ID:** PFM-G05-B06-CCR-001 V1.0  
**Related specification:** PFM-G05-B06-SPEC-001 V1.0  
**Related verification plan:** PFM-G05-B06-VP-001 V1.0  
**Branch:** feat/pfm-category-master  
**Review mode:** READ-ONLY  
**Harness:** Not created  
**Production/main:** Not modified

## 1. Review basis

The review compared the B06 draft specification and verification plan against:
- Accepted Founder decision baselines for CT-01, CT-02, CT-03, F09, F10, and F10-A01/F10-A02 as carried in the project decision history.
- `docs/specifications/IMP-02A_CATEGORY_MASTER.md`.
- `docs/architecture/LOCAL_DATABASE.md`.
- `src/domain/categories.js`.
- `src/domain/transaction-drafts.js`.
- `src/storage/database.js`.
- Existing Category Master and draft integrity tests.

The standalone CT-01/CT-02/CT-03 and F09/F10 contract documents were not present in the inspected `docs/specifications`, `docs/architecture`, or `docs/audit` directories on the reviewed branch. This is a document traceability limitation: the decision baselines can be compared, but full clause-by-clause document conformance cannot be certified in this review.

## 2. Findings

| ID | Contract requirement / question | Observed branch implementation | Assessment |
|---|---|---|---|
| CCR-01 | Domain mutation + operation registry + audit event commit atomically | Category and draft mutation paths use one IndexedDB readwrite transaction containing the relevant domain store, `operation_registry`, and `transaction_audit_events`. | **PARTIAL MATCH** — transaction design aligns for the inspected create/update/category mutation paths. |
| CCR-02 | Success only after transaction commit | Mutation promises resolve on transaction `complete`; abort rejects. | **MATCH** for the inspected mutation functions. |
| CCR-03 | Same operationId + same payload returns prior result without duplicate mutation | Existing registry entry is checked before mutation; same fingerprint returns `resultReference`. | **MATCH WITH LIMITATION** — only the currently implemented fingerprint representation is covered. |
| CCR-04 | Same operationId + changed payload is rejected | Different fingerprint sets `OPERATION_FINGERPRINT_CONFLICT` and aborts the transaction. | **MATCH WITH LIMITATION** — correctness depends on fingerprint canonicalization. |
| CCR-05 | Fingerprint binds canonical decision payload to schema identity/version | Current fingerprint input is `{ operationType, payload }`; no schema ID/version is visibly included. | **GAP** against accepted F10 decision. |
| CCR-06 | F10-A01 NFC/UTF-8 rules apply to canonical payload | Category names are NFC-normalized; general operation payload is recursively key-sorted and JSON-stringified, without visible full-payload NFC/UTF-8 canonicalization or pinned Unicode version. | **GAP / PARTIAL** — category-name normalization is not equivalent to canonicalizing the full payload. |
| CCR-07 | Typed numeric canonicalization | F10-A02 typed numeric canonicalization remains unresolved in the decision history. | **OPEN** — B06 excludes numeric representation-equivalence assertions. |
| CCR-08 | Unknown outcome must be reconciled from durable state before retry; outcomes COMMITTED / NOT_COMMITTED / UNKNOWN | Registry records `outcomeState: "COMPLETED"`; no dedicated application reconciliation service/API was found in the inspected modules. | **GAP** — benchmark may implement a read-only evaluator, but this is not an existing application recovery feature. |
| CCR-09 | UNKNOWN is fail-closed and blocks retry | No dedicated application-level UNKNOWN state or retry gate was found in the inspected modules. | **GAP** — can only be evaluated by a benchmark-specific oracle in this scope. |
| CCR-10 | Audit trail is append-only with event identity and per-aggregate ordering | Mutation paths add audit events with eventId, operationId, aggregateId, sequenceNumber, occurredAt, recordedAt; unique index on aggregateId + sequenceNumber. | **PARTIAL MATCH** — append-only through normal repository paths; direct IndexedDB mutation is not cryptographically prevented or independently tamper-evident. |
| CCR-11 | Critical mutation fails closed if audit cannot be committed | Audit and registry writes share the transaction; transaction abort rejects. | **MATCH** for inspected category/draft mutation paths. |
| CCR-12 | Quarantine recovery/reconciliation | Schema migration preserves unresolved drafts and writes quarantine companions. No user-facing or repository quarantine-recovery API was found. | **NOT IMPLEMENTED / OUT OF B06 SCOPE** — do not invent recovery semantics in the benchmark. |
| CCR-13 | Draft deletion follows operation identity + audit atomicity | The inspected draft `delete(id)` path deletes directly in a separate transaction and does not use the shared operation registry/audit mutation helper. | **GAP / EXCLUDED** — do not include draft deletion in B06. |

## 3. B06 scenario suitability

| B06 scenario | Contract alignment | Decision |
|---|---|---|
| B06-01 committed transaction with withheld acknowledgment, then reopen/reconcile | CT-01/F09 require persistent reconciliation; current implementation provides durable domain/registry/audit evidence but no app-level resolver | **Suitable as benchmark-level evidence evaluation only** |
| B06-02 abort before commit, then reopen | CT-03 atomicity; inspected code uses one transaction | **Suitable** |
| B06-03 exact same operationId and exact same payload replay | CT-01 idempotent replay; current registry lookup supports it | **Suitable, exact-payload only** |
| B06-04 same operationId with changed payload | CT-01/F10 conflict rule; current code rejects differing serialized fingerprint | **Suitable, subject to fingerprint limitation** |
| B06-05 incomplete/contradictory/unavailable evidence -> UNKNOWN | F09 fail-closed rule; no application resolver exists | **Suitable only to test benchmark oracle; does not prove app retry gate** |
| B06-06 close/reopen identity and event linkage | CT-02 persistence/order evidence | **Suitable** |

## 4. Required boundaries before harness creation

1. The harness must not claim full F10 fingerprint compliance. It may use exact-payload replay and a clearly different payload for conflict testing only.
2. The report must identify that COMMITTED/NOT_COMMITTED/UNKNOWN are benchmark classifications, not persisted registry states and not an existing application service.
3. UNKNOWN must always produce `retryAllowed: false` in the benchmark oracle. The report must not imply that the application currently enforces this gate.
4. No numeric-equivalence test may be added until F10-A02 is resolved.
5. No quarantine recovery, draft deletion, transaction lifecycle confirmation/cancellation, replacement chain, ledger posting, or outbox dispatch may be included.
6. No attempt may modify or “repair” contradictory evidence; preserve it for inspection and classify UNKNOWN.
7. Every test must use explicit unique sandbox database names; no default database open, enumeration, or cleanup.
8. If the purpose of B06 is to certify the full CT-01/F09 recovery workflow rather than benchmark durable evidence behavior, the missing application reconciliation service is a blocking implementation gap and requires a separate approved implementation scope.

## 5. Overall consistency conclusion

**Status: PARTIAL CONSISTENCY — HARNESS HOLD PENDING FOUNDER SCOPE CONFIRMATION.**

The B06 draft is aligned with the atomic write, commit acknowledgment, exact-payload idempotent replay, and fingerprint-conflict behavior visible in the current Category Master/draft mutation paths. It is not aligned with the full accepted F10 canonical fingerprint contract, and the application-level COMMITTED/NOT_COMMITTED/UNKNOWN reconciliation service and UNKNOWN retry gate are not present in the inspected implementation.

Therefore, the harness must not be created under a claim that it verifies full CT-01/F09 recovery conformance. A bounded benchmark can still measure durable evidence and apply a benchmark-only fail-closed classifier, but that result must be explicitly labelled as such. If full application recovery is the intended acceptance target, implementation work must be separately scoped and authorized.

No source code was changed by this READ-ONLY review. The two B06 planning documents are drafts and are not locked.
