# Local Database Architecture — P1

## Technology decision
P1 uses browser-native IndexedDB behind a small repository adapter. This is appropriate for a mobile-first PWA and avoids coupling the data layer to a UI framework. This decision applies only to local persistence; it does not select the future server database.

## Database
- Name: `pfm_local`
- Current schema version: 2
- Store `metadata`: keyPath `key`; application/database metadata.
- Store `migration_journal`: keyPath `id`; append-only schema migration evidence.
- Store `command_outbox`: keyPath `commandId`; locally durable commands, with indexes on `status` and `createdAt`.
- Store `quarantine`: keyPath `id`; isolated records retained for later recovery/reconciliation.

## Migration contract
- Schema versions increase monotonically.
- A migration runs only in IndexedDB's versionchange transaction.
- Existing records must remain intact unless a separately specified deterministic transform says otherwise.
- Migration failure aborts the versionchange transaction; the prior database version and records remain readable.
- Each applied migration records fromVersion, toVersion, appliedAt, and migrationId.
- Migrations must be deterministic and safe to retry after a failed upgrade.
- Never delete/recreate a populated store merely to simplify an upgrade.

## Outbox contract
- Persist a command before attempting network delivery.
- commandId is unique and immutable.
- payloadFingerprint is immutable after first persistence.
- Same commandId and same fingerprint returns the existing record; same commandId with a different fingerprint is rejected.
- Outbox states: LOCAL_SAVED, SYNC_PENDING, SERVER_ACCEPTED, SUCCEEDED, REJECTED, UNKNOWN, RECONCILIATION_PENDING.
- P1 does not implement network delivery or financial posting.

## P1 exclusions
No account, transaction, journal, budget, user-authentication, or remote-sync stores are created in this phase. Those schemas belong to later approved phases.
