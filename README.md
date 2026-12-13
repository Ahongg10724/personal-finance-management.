# Personal Finance Management (PFM)

An independent personal finance management project designed around reliable financial records, multi-device access, and recoverable user data.

> **Project status:** IMP-01 — Application & PWA Foundation in progress on a scoped feature branch.  
> **Verified main baseline:** P2 foundations and P2 remediation merged through `795a48018126d2569d1ad64a16fb6f69771554ee`.

## Project Direction

PFM is intended to evolve into a personal finance management system that can be accessed by the same user across multiple devices. The project prioritizes correctness of financial records and protection of user data before production financial operations are enabled.

## Product Principles

- **Financial integrity:** financial transactions remain traceable and internally consistent.
- **Local-first experience:** drafts and permitted local data remain usable without a network connection.
- **Multi-device access:** authoritative financial operations require a controlled commit authority.
- **Controlled synchronization:** synchronization must not silently overwrite or duplicate financial operations.
- **Recoverability:** backup and restore processes must preserve data integrity and transaction history.
- **Governed change:** repository changes require bounded Founder authorization.

## Implemented Foundations

- **P0:** repository foundation, governance skeleton and CI.
- **P1:** local IndexedDB database foundation, migration and command outbox.
- **P2:** Account repository and income, expense and transfer transaction drafts.
- **P2 remediation:** amount validation, draft identity protections, persistence and migration tests; merged to main in PR #4.

P2 stores draft intent only. It does not create journal entries, post transactions, calculate authoritative balances, mutate ledger state, sync to a server, or authenticate users.

## Current Work State

- **IMP-01:** Application & PWA Foundation authorized on `feat/pfm-application-pwa-foundation`.
- Frontend shell, account workspace, application use-case boundary, Vite build, PWA manifest and offline shell are being added within the bounded IMP-01 scope.
- Android browser/PWA persistence and installation verification remain required device-level evidence.
- Ledger posting, journal entries, authoritative balances, server authority, authentication, synchronization, backup/restore UI, period closing, and FX are outside IMP-01.
- CT-08 design baseline is Founder-ratified; subsequent financial work packages require their own bounded implementation scope and verification.

## Architecture Direction

The intended dependency direction is:

`UI → Application / Use Cases → Domain / Repositories → Storage Adapter → IndexedDB`

UI components must not access IndexedDB directly. The PWA service worker caches the application shell and same-origin static resources only; it does not cache API requests or financial command responses.

## Governance

Statuses are explicit:

- **Proposed:** under review; not approved.
- **Founder Ratified:** design baseline accepted by the Founder.
- **Locked:** formally finalized and controlled against unapproved changes.
- **Implementation Authorized:** explicit permission for a bounded implementation scope.
- **Verified:** acceptance evidence exists and has passed review.

Design ratification does not itself authorize unrelated code changes. Every implementation authorization defines repository, branch, scope, exclusions, acceptance criteria and review requirements.

## Change Control

- Do not modify `main` directly.
- Work on the authorized feature branch and submit a pull request for review.
- No merge to `main` without separate explicit Founder action.
- The original `belanja-keluarga` repository is separate and is not modified or copied.

---

PFM — **Financial clarity. Data integrity. Controlled progress.**
