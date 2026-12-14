# PFM-G05-B05 — Verification Plan

**Document ID:** PFM-G05-B05-VP-001 V1.0  
**Authorization:** PFM-G05-B05-IA-001 V1.0  
**Branch:** feat/pfm-category-master

| Scenario | Procedure | Required evidence |
|---|---|---|
| B05-01 Blocked upgrade | Hold v3 connection; request v4; observe blocked; close blocker; await success | blocked event, completion, resulting version 4 |
| B05-02 Migration failure | Create v3 fixture; abort upgrade from migration hook; reopen | rejected upgrade, version 3, source row preserved |
| B05-03 Transaction abort | Queue writes to two stores; abort transaction; read both stores | abort observed, both stores empty |
| B05-04 Reopen | Close/reopen databases after scenarios | expected versions and source record state |
| B05-05 Cleanup | User confirms cleanup for current-run names only | per-database deletion outcome |

## Execution controls
- Each scenario gets its own `pfm_g05_b05_sandbox_*` database.
- No code path uses the default database name; every open call receives an explicit sandbox name.
- Cleanup registry is populated only by names generated in the current page session.
- Cleanup uses exact names from that registry and a single explicit confirmation.
- Any unexpected error produces FAIL/BLOCKED, never PASS.

## Evidence fields
`benchmarkId`, `status`, `environment`, `scenarios`, `databaseNames`, `executedAt`, `limitations`.
