# IMP-01 — Application & PWA Foundation

**Authorization:** PFM-IMP-IA-001 V1.0  
**Branch:** `feat/pfm-application-pwa-foundation`  
**Base:** `795a48018126d2569d1ad64a16fb6f69771554ee`  
**Status:** Implementation in progress; automated CI verification passed; Android/PWA device verification pending.

## Objective

Introduce the first usable PFM application shell without changing the P1/P2 storage schema or claiming financial functionality that has not been implemented.

## Architecture

`UI → Application / Use Cases → Domain / Repositories → IndexedDB`

- `src/ui`: React interface and presentation state.
- `src/application`: application-level account use cases.
- `src/domain`: existing P2 account and draft repositories.
- `src/storage`: existing IndexedDB adapter and schema v3.
- `public`: PWA manifest, icon, and service worker.

The UI must not import or call IndexedDB directly. The service worker is limited to static same-origin application resources; API paths are excluded.

## Implemented surface

- React + Vite bootstrap.
- Responsive Indonesian account workspace.
- Local account list and account creation through the existing P2 repository.
- Application-level account use-case wrapper.
- PWA manifest and SVG icon.
- Offline application-shell service worker.
- CI production build step.
- Existing test command retained and expanded to include application tests.

## Non-goals

This work package does not implement ledger posting, financial balances, category master, authentication, remote sync, multi-device authority, backup/restore, period closing, reporting, or FX.

## Verification

Automated:
- Python repository/documentation checks.
- Existing Node storage and P2 domain tests.
- Application use-case tests.
- Vite production build.

Automated evidence: GitHub Actions run #57 passed on commit `aa6aa46c56e2dc05200553093f5899f7f19bd2db`; run #61 also passed on commit `83b94a9572d45a97ad8d06c6cb1b6dadaf889b0d`. Both runs completed documentation checks, repository tests, storage/domain/application tests, and the production build.

Manual/device:
- Installability on Android Chrome.
- Launch from installed PWA.
- First online load followed by offline reload.
- Account creation and persistence after app/browser restart.
- No data loss during service-worker update.

## Acceptance

IMP-01 is accepted only when automated CI passes, production assets are generated, and manual device checks are recorded separately. A CI pass alone does not prove Android PWA lifecycle behavior.
