# Personal Finance Management (PFM)

An independent personal finance management project designed around reliable financial records, multi-device access, and recoverable user data.

> **Project status:** P2 remediation in progress  
> **Implementation status:** P0, P1 and P2 foundations merged; P2 remediation authorized on a bounded feature branch. P3 is not authorized.

## Project Direction

PFM is intended to evolve from a simple household envelope-budgeting application into a personal finance management system that can be accessed by the same user across multiple devices.

The project prioritizes correctness of financial records and protection of user data before application implementation.

## Product Principles

- **Financial integrity:** financial transactions must remain traceable and internally consistent.
- **Multi-device access:** one user account can access their data from multiple authorized devices.
- **Controlled synchronization:** synchronization must not silently overwrite or duplicate financial operations.
- **Recoverability:** backup and restore processes must preserve data integrity and transaction history.
- **Data protection:** user data must be isolated and protected through explicit access controls.
- **Governed change:** implementation and repository changes require the appropriate Founder authorization.

## Implemented Foundations

- **P0:** repository foundation, governance skeleton and CI.
- **P1:** local IndexedDB database foundation, migration and command outbox.
- **P2:** Account repository and income, expense and transfer transaction drafts.

P2 stores draft intent only. Ledger posting, journal entries and authoritative balance mutation are not implemented in P2.

## Current Work State

- PFM-P2 Final Audit identified seven remediation findings.
- PFM-P2-RS-001 V1.1 is an accepted remediation baseline.
- PFM-P2-IA-001 V1.0 authorizes bounded remediation on branch feat/pfm-p2-remediation.
- Remediation is in progress; final acceptance is pending.
- Android browser/PWA persistence verification remains a separate required evidence item.
- P3 is on hold and is not authorized.

## Project Governance

Work is organized through audit and design work packages. Decisions are recorded with explicit status:

- **Proposed:** under review; not approved.
- **Accepted baseline:** a Founder decision accepted for design evaluation; not necessarily locked.
- **Locked:** formally finalized and controlled against unapproved changes.
- **Authorized for implementation:** explicit permission to implement a defined scope.

Acceptance of a design decision does not, by itself, authorize code changes. Every implementation authorization has a bounded repository, branch, file scope, exclusions, acceptance criteria and validity period.

## Initial Product Scope

The design work is expected to cover:

- User identity and authentication
- Accounts and financial balances
- Transaction ledger for income, expenses, and transfers
- Budgets, envelopes, savings, and reporting
- Draft, validation, posting, cancellation, and correction workflows
- Multi-device synchronization and conflict handling
- Idempotency and transaction integrity
- Backup, restore, audit evidence, and trusted checkpoints

These items describe the intended product direction; they are not a statement that all features have been implemented.

## Repository Structure

- governance/ — Founder decisions and approval records
- audit/ — system audit and master audit register
- specifications/ — financial and technical specifications
- architecture/ — approved system architecture
- implementation/ — implementation plans and authorized work packages
- tests/ — acceptance criteria and verification plans

## Change Control

All changes must remain within the scope explicitly approved by the Founder. The main branch is not modified directly; remediation is developed on a scoped feature branch and submitted for review. Merge to main requires separate explicit Founder action.

The original belanja-keluarga repository is separate and is not modified or copied as part of this project.

---

PFM — **Financial clarity. Data integrity. Controlled progress.**
