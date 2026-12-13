# Personal Finance Management (PFM)

An independent personal finance management project designed around reliable financial records, multi-device access, and recoverable user data.

> **Project status:** Audit & Design Phase  
> **Implementation status:** Not authorized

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

## Initial Scope

The design work is expected to cover:

- User identity and authentication
- Accounts and financial balances
- Transaction ledger for income, expenses, and transfers
- Budgets, envelopes, savings, and reporting
- Draft, validation, posting, cancellation, and correction workflows
- Multi-device synchronization and conflict handling
- Idempotency and transaction integrity
- Backup, restore, audit evidence, and trusted checkpoints

These items describe the intended design scope; they are not a statement that the features have been implemented.

## Project Governance

Work is organized through audit and design work packages. Decisions are recorded with explicit status:

- **Proposed:** under review; not approved.
- **Accepted baseline:** a Founder decision accepted for design evaluation; not necessarily locked.
- **Locked:** formally finalized and controlled against unapproved changes.
- **Authorized for implementation:** explicit permission to implement a defined scope.

Acceptance of a design decision does not, by itself, authorize code changes.

## Current Work State

- Repository established as the documentation home for PFM.
- System audit findings and financial-management design are under review.
- Technical architecture and implementation planning are pending completion of the relevant design gates.
- No application implementation is authorized at this stage.

## Repository Structure

The planned documentation areas are:

- `governance/` — Founder decisions and approval records
- `audit/` — system audit and master audit register
- `specifications/` — financial and technical specifications
- `architecture/` — approved system architecture
- `implementation/` — implementation plans and authorized work packages
- `tests/` — acceptance criteria and verification plans

Directories and documents will be added through separately reviewed changes.

## Change Control

Do not treat this repository as authorization to implement the application. Changes must remain within the scope explicitly approved by the Founder. The original `belanja-keluarga` repository is separate and is not modified or copied as part of this initial repository setup.

---

PFM — **Financial clarity. Data integrity. Controlled progress.**
