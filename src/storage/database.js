export const DATABASE_NAME = "pfm_local";
export const DATABASE_VERSION = 3;

const STORE = Object.freeze({
  metadata: "metadata",
  migrations: "migration_journal",
  outbox: "command_outbox",
  quarantine: "quarantine",
  accounts: "accounts",
  drafts: "transaction_drafts",
});

function ensureStore(db, name, options) {
  return db.objectStoreNames.contains(name) ? null : db.createObjectStore(name, options);
}

function recordMigration(tx, fromVersion, toVersion, migrationId) {
  tx.objectStore(STORE.migrations).put({
    id: migrationId, fromVersion, toVersion, appliedAt: new Date().toISOString(),
  });
}

export function applySchemaUpgrade(db, tx, oldVersion, newVersion, migrationHook) {
  if (oldVersion < 1 && newVersion >= 1) {
    ensureStore(db, STORE.metadata, { keyPath: "key" });
    ensureStore(db, STORE.migrations, { keyPath: "id" });
    const outbox = ensureStore(db, STORE.outbox, { keyPath: "commandId" });
    if (outbox) {
      outbox.createIndex("by_status", "status", { unique: false });
      outbox.createIndex("by_created_at", "createdAt", { unique: false });
    }
    recordMigration(tx, 0, 1, "schema-0-to-1");
  }
  if (oldVersion < 2 && newVersion >= 2) {
    ensureStore(db, STORE.quarantine, { keyPath: "id" });
    recordMigration(tx, 1, 2, "schema-1-to-2");
    if (migrationHook) migrationHook({ db, tx, oldVersion, newVersion });
  }
  if (oldVersion < 3 && newVersion >= 3) {
    ensureStore(db, STORE.accounts, { keyPath: "id" });
    const drafts = ensureStore(db, STORE.drafts, { keyPath: "id" });
    if (drafts) {
      drafts.createIndex("by_type", "type", { unique: false });
      drafts.createIndex("by_status", "status", { unique: false });
      drafts.createIndex("by_created_at", "createdAt", { unique: false });
    }
    recordMigration(tx, 2, 3, "schema-2-to-3");
    if (migrationHook) migrationHook({ db, tx, oldVersion, newVersion });
  }
}

export function openDatabase({
  name = DATABASE_NAME, version = DATABASE_VERSION,
  indexedDBFactory = globalThis.indexedDB, migrationHook,
} = {}) {
  if (!indexedDBFactory) return Promise.reject(new Error("INDEXEDDB_UNAVAILABLE"));
  return new Promise((resolve, reject) => {
    const request = indexedDBFactory.open(name, version);
    request.onupgradeneeded = (event) => {
      try {
        applySchemaUpgrade(request.result, request.transaction, event.oldVersion, event.newVersion, migrationHook);
      } catch (error) {
        request.transaction.abort();
        reject(error);
      }
    };
    request.onerror = () => reject(request.error ?? new Error("DATABASE_OPEN_FAILED"));
    request.onblocked = () => reject(new Error("DATABASE_UPGRADE_BLOCKED"));
    request.onsuccess = () => resolve(request.result);
  });
}

export function saveOutboxCommand(db, command) {
  for (const field of ["commandId", "payloadFingerprint", "status", "createdAt"]) {
    if (!command?.[field]) throw new Error(`INVALID_OUTBOX_COMMAND:${field}`);
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE.outbox, "readwrite");
    const store = tx.objectStore(STORE.outbox);
    const request = store.get(command.commandId);
    let result;
    request.onsuccess = () => {
      const existing = request.result;
      if (existing) {
        if (existing.payloadFingerprint !== command.payloadFingerprint) {
          tx.abort(); reject(new Error("IDEMPOTENCY_KEY_REUSE")); return;
        }
        result = existing;
      } else {
        store.add(command); result = command;
      }
    };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error ?? new Error("OUTBOX_WRITE_FAILED"));
    tx.onabort = () => reject(tx.error ?? new Error("OUTBOX_WRITE_ABORTED"));
  });
}

export function getOutboxCommand(db, commandId) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE.outbox, "readonly");
    const request = tx.objectStore(STORE.outbox).get(commandId);
    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => reject(request.error ?? new Error("OUTBOX_READ_FAILED"));
  });
}

export function listOutboxCommands(db, status) {
  return new Promise((resolve, reject) => {
    const store = db.transaction(STORE.outbox, "readonly").objectStore(STORE.outbox);
    const request = status ? store.index("by_status").getAll(status) : store.getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("OUTBOX_LIST_FAILED"));
  });
}
