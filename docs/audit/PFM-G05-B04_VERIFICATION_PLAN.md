# PFM-G05-B04 Verification Plan

**Document ID:** PFM-G05-B04-VER-001 V1.0  
**Authorization:** PFM-G05-B04-IA-001 V1.0  
**Branch:** feat/pfm-category-master  
**Status:** Harness implementation authorized; device execution pending.

## 1. Test matrix

| ID | Test | Expected evidence | Status |
|---|---|---|---|
| B04-01 | Browser/device metadata | UA, platform, secure context, deviceMemory hint, performance.memory if exposed | NOT RUN |
| B04-02 | Storage estimate baseline | usage/quota and estimate support flag | NOT RUN |
| B04-03 | Bounded sandbox writes (max 16 MiB) | records written, bytes, quota error/abort status | NOT RUN |
| B04-04 | Post-write storage estimate | usage/quota after writes where supported | NOT RUN |
| B04-05 | Close/reopen persistence | record count, bytes, per-record checksum | NOT RUN |
| B04-06 | Bounded memory diagnostic (max 8 MiB) | allocation/release outcome and available heap diagnostics | NOT RUN |
| B04-07 | JSON evidence | complete report with limitations | NOT RUN |
| B04-08 | Sandbox cleanup guard | only current-run database can be deleted | NOT RUN |

## 2. Safety constraints

No intentional device storage exhaustion or out-of-memory condition. Synthetic IndexedDB payload is capped at 16 MiB; temporary memory probe capped at 8 MiB. The harness must not access `pfm_local` or other PFM databases. Missing browser APIs are recorded as unavailable, not treated as test failure.

## 3. Status semantics

- PASS: bounded test executed and all applicable integrity checks passed.
- FAIL: test executed and an expected integrity/safety condition failed.
- BLOCKED: execution could not complete, including quota errors or unavailable required primitives.
- NOT RUN: no execution evidence.
- NOT APPLICABLE: API not exposed, with reason recorded.

## 4. Limitations

This test is an observational bounded-load probe. It does not simulate actual device-wide low storage or low memory and cannot establish a maximum application capacity. StorageManager estimates may be approximate; navigator.deviceMemory and performance.memory are browser hints/diagnostics, not direct physical measurements.

## 5. Release and governance

No production deployment, primary database access, main-branch change, PR merge, or capacity claim is authorized by this verification plan. Founder review of the JSON evidence and assessment is required after device execution.
