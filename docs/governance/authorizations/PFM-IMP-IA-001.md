# PFM-IMP-IA-001 V1.0 — Application & PWA Foundation Authorization

**Status:** Founder Authorized  
**Authorization date:** 2026-12-13  
**Repository:** `Ahongg10724/personal-finance-management.`  
**Base branch:** `main`  
**Base commit:** `795a48018126d2569d1ad64a16fb6f69771554ee`  
**Authorized branch:** `feat/pfm-application-pwa-foundation`  
**Work package:** IMP-01 — Application & PWA Foundation  
**Executor:** ChatGPT through the connected GitHub integration

## Authorization

The Founder explicitly authorized PFM-IMP-IA-001 V1.0 in the conversation on 2026-12-13. This authorization permits implementation only within the scope and exclusions below.

## Authorized scope

- Add a React application entry point and responsive application shell.
- Add Vite development, production build, and preview scripts.
- Add the Application / Use Case boundary for account operations.
- Add an account workspace integrated with the existing P2 account repository.
- Add PWA manifest and application icon.
- Add a service worker for same-origin static application shell caching.
- Extend CI to run the production build while retaining existing tests.
- Add implementation and verification documentation.

## Explicit exclusions

- No direct changes to `main`.
- No merge to `main`; Founder review and merge remain separate.
- No ledger, journal, posting, reversal, balance projection, or authoritative balance mutation.
- No schema or migration changes.
- No Category Master implementation.
- No authentication, server API, remote sync, multi-device commit authority, or production financial command delivery.
- No backup/restore implementation.
- No period closing, report snapshots, FX, or multi-currency accounting.
- No deletion or rewriting of existing user data or P1/P2 behavior.
- No production deployment or hosting configuration that requires credentials/secrets.

## Acceptance criteria

1. The application builds with `npm run build`.
2. Existing P1/P2 storage and domain tests remain passing.
3. Application use cases call domain repositories; UI does not access IndexedDB directly.
4. The account workspace can list and create local accounts using the existing P2 contract.
5. PWA manifest and service worker are included in the production build.
6. Service worker caches only same-origin static application resources and does not cache API requests.
7. Offline navigation can load the cached application shell after an initial successful online load.
8. CI executes the existing test suite and the production build.
9. No schema changes, financial posting, or authoritative balance behavior are introduced.
10. Changes are submitted for Founder review in a PR targeting `main`; no merge is performed by this authorization.

## Evidence required

- GitHub Actions CI result for the feature branch.
- Production build output.
- Source review of application/domain/storage dependency direction.
- PWA manifest and service worker inspection.
- Real Android browser installation, offline reload, and IndexedDB persistence test remains a required external/device verification; it must not be claimed from CI alone.

## Completion rule

IMP-01 may be marked implementation-complete only after automated acceptance checks pass and a reviewable PR is available. Android/PWA device verification remains separately tracked. This authorization does not authorize subsequent work packages.
