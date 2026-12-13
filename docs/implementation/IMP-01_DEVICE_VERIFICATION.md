# IMP-01 — Android / PWA Device Verification Record

**Status:** Pending manual Founder/device execution  
**Target:** Android Chrome  
**Branch under review:** `feat/pfm-application-pwa-foundation`  
**PR:** #5

Do not mark any item PASS until it has been performed on the target device and evidence is recorded.

| ID | Test | Expected result | Status |
|---|---|---|---|
| DEV-01 | Open deployed HTTPS application | Application shell loads without console/runtime error | PENDING |
| DEV-02 | Inspect browser install prompt/menu | PFM is offered as installable PWA | PENDING |
| DEV-03 | Install and launch PFM | Standalone app opens with correct name/icon | PENDING |
| DEV-04 | Create a local account | Account appears in the account list | PENDING |
| DEV-05 | Close and reopen installed PWA | Account remains available | PENDING |
| DEV-06 | Reload while online | App shell and account list load | PENDING |
| DEV-07 | After a successful online load, disable network and reload | Cached shell loads; local account data remains readable | PENDING |
| DEV-08 | Re-enable network and reload | App returns to normal online state without duplicate data | PENDING |
| DEV-09 | Update service worker/application version | Existing IndexedDB account data remains intact | PENDING |
| DEV-10 | Inspect offline/API behavior | No API/financial command response is cached by service worker | PENDING |

## Evidence to record

For every test, record:
- device model and Android version;
- Chrome version;
- deployed URL and deployment commit;
- test date/time;
- actual result;
- screenshot or short recording where appropriate;
- issue ID for any failure.

## Safety boundary

This IMP-01 build is an account workspace only. It does not provide ledger posting or authoritative balances. Do not use it to make financial decisions or treat account records as reconciled bank balances.
