# IMP-02A — Category Master Specification

**Document ID:** PFM-IMP-02A-CMS-001  
**Implementation baseline:** v1.0 design baseline + C02 remediation requirements  
**Repository:** Ahongg10724/personal-finance-management.  
**Branch:** feat/pfm-category-master  
**Base commit:** c944dced27d62039c776940711f1b4be0f280524  
**Authorization:** PFM-IMP-IA-002 V1.0  
**Status:** Implementation in progress; acceptance traceability and verification remain open.

## 1. Purpose and scope

Implement a local Category Master for income and expense drafts. Preserve the Local-First architecture and existing v3 user data. Category Master is a classification layer only; it does not own Chart of Accounts mapping, ledger posting, balances, or multi-device commit authority.

## 2. Approved system catalog

The approved catalog is deterministic and uses permanent IDs:

| ID | Type | Name |
|---|---|---|
| sys-income-salary-v1 | income | Gaji |
| sys-income-business-v1 | income | Bisnis |
| sys-income-investment-v1 | income | Investasi |
| sys-income-other-v1 | income | Pendapatan Lainnya |
| sys-expense-food-v1 | expense | Makanan |
| sys-expense-transport-v1 | expense | Transportasi |
| sys-expense-housing-v1 | expense | Tempat Tinggal |
| sys-expense-utilities-v1 | expense | Utilitas |
| sys-expense-health-v1 | expense | Kesehatan |
| sys-expense-education-v1 | expense | Pendidikan |
| sys-expense-shopping-v1 | expense | Belanja |
| sys-expense-other-v1 | expense | Pengeluaran Lainnya |

System categories are not editable, archivable, or deletable through user category operations. Catalog changes require a versioned application migration.

## 3. Category entity

Category fields:
- id: permanent identity.
- type: income or expense.
- name: display name.
- normalizedName: NFC-normalized, trimmed, repeated whitespace collapsed, lowercase.
- origin: system or user.
- status: active or archived.
- parentCategoryId: optional; one-level hierarchy only.
- categoryVersion: name snapshot version.
- createdAt, updatedAt; archive metadata when applicable.

## 4. Name uniqueness

Unique index: (type, normalizedName), across active and archived categories. Same name may exist for different types. Archived names remain reserved; no automatic rename on restore collision.

## 5. Hierarchy

Only one-level parent-child hierarchy is permitted. Parent and child must have the same type. A child cannot become a parent. Re-parenting a category that has children is rejected. System categories cannot be re-parented.

## 6. Lifecycle

- Create: user category only, with permanent ID.
- Rename: user category only; increments categoryVersion and appends name history.
- Archive: parent archive atomically archives active children and associates them with one archiveGroupId.
- Restore: parent first; caller explicitly selects children from the same archive group. Other archived children remain archived.
- Physical category deletion is not exposed.

## 7. Operation registry and audit

Category mutations use one IndexedDB readwrite transaction containing the domain mutation, operation registry entry, and audit event. Rename also writes category name history. Operation IDs are permanent idempotency identities; same ID and same canonical payload returns the stored result; same ID and different payload is rejected. Audit events are append-only through normal repository operations and ordered per aggregate.

The current implementation stores canonical serialized payload fingerprints with fingerprintVersion=1. This is an application-level deterministic fingerprint, not a cryptographic tamper-proof digest. Cryptographic integrity requirements must be reconciled with the final CT-02 specification before claiming tamper evidence.

## 8. Draft integration

Income and expense drafts require an active category whose type matches the draft type. Category and account reads occur inside the same coordinated transaction as draft write, operation registry, and audit event. Drafts preserve categoryId, categoryType, categoryNameSnapshot, and categoryVersionSnapshot. Rename does not rewrite existing snapshots. Explicit category reselection refreshes the snapshot. Transfer drafts remain category-free.

## 9. v3 to v4 migration

Schema v4 adds:
- categories
- category_name_history
- operation_registry
- transaction_audit_events

Existing stores remain: metadata, migration_journal, command_outbox, quarantine, accounts, transaction_drafts.

Migration seeds the deterministic system catalog. A legacy category reference is resolved only when the existing category ID exactly matches an approved system category of the same transaction type. Otherwise, the original draft and original category ID are preserved, the draft is marked unresolved, and a quarantine companion is created. No name, note, amount, or frequency guessing is permitted.

Migration executes in the IndexedDB versionchange transaction. A failed request or injected migration failure must abort the upgrade and leave v3 usable. No network or external asynchronous work is permitted during upgrade.

## 10. Quarantine and recovery

Legacy unresolved drafts remain preserved and cannot be treated as category-resolved. Recovery requires a proven target, matching type, active category and parent, no uniqueness/hierarchy conflict, explicit operation identity, and atomic update of draft, quarantine, registry, and audit. Recovery rejection and retry semantics remain subject to C02-F05/F07/F08 closure; they are not claimed complete by this implementation slice.

## 11. Acceptance and test traceability

The historical design record reports 22 Acceptance Criteria and 35 test scenarios. The original individual AC and test definitions have not yet been recovered in this implementation session. The 35 count is not a pass result; no execution is implied.

The repository test additions in this branch cover selected implementation invariants. They are not a substitute for the original 22-AC/35-test matrix. F-01 remains open until the source matrix is recovered and mapped as AC → test case → expected result → evidence → execution status.

## 12. Boundaries and exclusions

Excluded:
- COA mapping and ledger integration.
- Posting, reversal, and authoritative balances.
- Multi-device synchronization or distributed atomicity.
- Authentication, server APIs, backup/restore, and unrelated UI expansion.
- Changes to main or merge without separate Founder approval.

## 13. Open verification gates

- Original AC/test matrix recovery (F-01).
- Legacy original-ID preservation and recovery semantics (F-05/F-06/F-07/F-08).
- Migration capacity benchmark (G-05).
- Real-device Android Chrome/PWA verification (G-06).
- Cross-consistency confirmation against final CT-01/02/03 and the complete IMP-02A specification.

**Governance:** Founder authorized bounded implementation through PFM-IMP-IA-002 V1.0. Authorization does not constitute specification lock, test acceptance, or merge approval.
