# PFM-G05-B04 — Storage & Memory Constraint Benchmark

**Document ID:** PFM-G05-B04-SPEC-001 V1.0  
**Authorization:** PFM-G05-B04-IA-001 V1.0 — Founder approved, Option A  
**Branch:** feat/pfm-category-master  
**Status:** Approved for bounded sandbox implementation

## 1. Objective

Collect reproducible browser/device evidence about storage quota estimates, bounded IndexedDB write/read persistence, and available memory diagnostics without risking user data or intentionally exhausting device resources.

## 2. Safety boundary

- Use only a uniquely named database beginning with `pfm_g05_b04_sandbox_`.
- Never open, enumerate, modify, or delete `pfm_local` or any other PFM application database.
- Maximum synthetic IndexedDB payload per run: 16 MiB.
- Maximum temporary memory probe: 8 MiB; release immediately after measurement.
- Do not fill device storage, request persistent storage, or deliberately trigger browser/device out-of-memory conditions.
- Stop and report BLOCKED/FAIL on quota errors, transaction aborts, or unexpected resource behavior.
- Cleanup may delete only the exact database name created by the current run after explicit user confirmation.

## 3. Measurement protocol

1. Record browser, secure-context, online, deviceMemory hint, and performance.memory diagnostics when available.
2. Record StorageManager estimate (usage/quota) when exposed; absence is NOT APPLICABLE, not zero.
3. Create an isolated sandbox IndexedDB database and write up to sixteen 1 MiB synthetic records in one record per transaction.
4. Record storage estimate after writes when available.
5. Close and reopen the database; verify record count, byte count, and SHA-256 checksums.
6. Run a bounded 8 MiB memory allocation/release probe only when the operator explicitly starts it; report it as a diagnostic, not a physical RAM measurement.
7. Produce JSON evidence with environment, measurements, checks, limitations, and status.
8. Keep the sandbox until the operator explicitly confirms cleanup.

## 4. Acceptance criteria

- AC-01: Environment metadata is captured; unavailable browser metrics are represented as null/unavailable.
- AC-02: Storage estimate is captured before and after bounded writes where supported.
- AC-03: Synthetic writes remain within the 16 MiB cap.
- AC-04: Close/reopen preserves all written records and checksums.
- AC-05: Memory probe never exceeds 8 MiB and releases its buffer.
- AC-06: Quota errors, aborts, or failed integrity checks cannot produce PASS.
- AC-07: Report identifies that bounded load does not establish behavior at actual quota exhaustion or device-wide low-memory conditions.
- AC-08: Cleanup is constrained to the exact current-run sandbox database.

## 5. Interpretation

A PASS means only that the bounded probe completed and its recorded data remained intact in the observed browser session. It does not establish a maximum application capacity, low-storage guarantee, physical RAM availability, or behavior under actual device-wide resource exhaustion. Storage quota APIs are estimates and browser memory APIs are incomplete/implementation-dependent.

## 6. Deliverables

- Isolated B04 harness page and module.
- JSON report from the user's actual Android/PWA browser.
- Assessment comparing observed before/after storage metrics and persistence checks.
- No production changes and no merge to main.
