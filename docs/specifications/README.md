# PFM Specifications

The following specifications are design baselines for Founder review. They are not implementation authorization by themselves.

| Document | Version | Status |
|---|---:|---|
| SBR-002-C02 Interface Contracts | 0.9 | Consolidated draft |
| SBR-002-C03 Cross-Consistency | 0.9 | Consolidated draft |
| SBR-001 / SBR-002 Review Register | 0.9 | Founder review pending |
| Product Requirements Specification | 0.9 | Founder review draft |
| Financial Domain & Ledger | 0.9 | Founder review draft |
| Data Model & Sync | 0.9 | Founder review draft |
| Security & Technical Architecture | 0.9 | Founder review draft |
| Implementation Mapping & Test Plan | 0.9 | Planning draft |

## Implementation sequencing
P0 Repository Foundation & CI → P1 Local DB & migration → P2 accounts/transaction drafts → P3 ledger/posting/reversal/idempotency → P4 backup/restore → P5 authentication/device management → P6 multi-device sync → P7 budgets/envelopes/reporting → P8 security hardening/release tests.

Do not infer a locked specification from a draft version.
