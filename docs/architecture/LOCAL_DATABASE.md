# Local Database & Domain Architecture — P1/P2

## Persistence
The application uses browser-native IndexedDB in `pfm_local`. Current schema version: **3**.
Schema upgrades execute only inside IndexedDB versionchange transactions. Existing stores and records are preserved. Migration failure must abort the upgrade and retain the prior usable database.

## Stores
- `metadata` — application/database metadata.
- `migration_journal` — append-only schema migration evidence.
- `command_outbox` — locally durable commands; no network delivery in P1/P2.
- `quarantine` — isolated records for later recovery/reconciliation.
- `accounts` — local account entities keyed by immutable `id`.
- `transaction_drafts` — editable income, expense, and transfer drafts keyed by immutable `id`.

## P2 account contract
Account fields: `id`, `name`, `type`, `currency`, `status`, `createdAt`, `updatedAt`.
Supported types: `cash`, `bank`, `e_wallet`, `other`. Supported currencies in P2: IDR, USD, EUR, SGD, MYR, AUD, JPY, CNY, GBP. Accounts can be created, read, listed, updated, and archived. Archive is reversible through update to active; archived accounts cannot be selected for new or edited drafts.

## P2 transaction draft contract
- Types: `income`, `expense`, `transfer`.
- Amount is a positive decimal string with up to two fractional digits; floating-point arithmetic is not used.
- Currency is an explicit supported ISO-style code and must match linked account currency.
- Income/expense require one active account and a non-empty category ID.
- Transfer requires distinct active source/destination accounts in the same currency; category is not applicable.
- Draft records have `status: draft`, timestamps, optional note and occurrence timestamp.
- Drafts can be created, read, listed, updated, and deleted before posting.

## Financial boundary
P2 stores draft intent only. It does not create journal entries, post transactions, calculate authoritative balances, mutate ledger state, sync to a server, or treat drafts as financial facts. Ledger posting and balance effects are deferred to P3.

## Outbox
P1 command identity/fingerprint rules remain unchanged. P2 does not dispatch outbox commands.
