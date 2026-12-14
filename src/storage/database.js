export const DATABASE_NAME = "pfm_local";
export const DATABASE_VERSION = 4;

const STORE = Object.freeze({
  metadata: "metadata",
  migrations: "migration_journal",
  outbox: "command_outbox",
  quarantine: "quarantine",
  accounts: "accounts",
  drafts: "transaction_drafts",
  categories: "categories",
  categoryHistory: "category_name_history",
  operations: "operation_registry",
  audit: "transaction_audit_events",
});

export const SYSTEM_CATEGORIES = Object.freeze([
  ["sys-income-salary-v1", "income", "Gaji"],
  ["sys-income-business-v1", "income", "Bisnis"],
  ["sys-income-investment-v1", "income", "Investasi"],
  ["sys-income-other-v1", "income", "Pendapatan Lainnya"],
  ["sys-expense-food-v1", "expense", "Makanan"],
  ["sys-expense-transport-v1", "expense", "Transportasi"],
  ["sys-expense-housing-v1", "expense", "Tempat Tinggal"],
  ["sys-expense-utilities-v1", "expense", "Utilitas"],
  ["sys-expense-health-v1", "expense", "Kesehatan"],
  ["sys-expense-education-v1", "expense", "Pendidikan"],
  ["sys-expense-shopping-v1", "expense", "Belanja"],
  ["sys-expense-other-v1", "expense", "Pengeluaran Lainnya"],
].map(([id, type, name]) => Object.freeze({ id, type, name })));

export function normalizeCategoryName(value) {
  if (typeof value !== "string") throw new Error("INVALID_CATEGORY_NAME");
  const normalized = value.normalize("NFC").trim().replace(/\\s+/gu, " ");
  if (!normalized || normalized.length > 80) throw new Error("INVALID_CATEGORY_NAME");
  return normalized;
}

export function categoryNameKey(value) {
  return normalizeCategoryName(value).toLocaleLowerCase("und");
}

function ensureStore(db, name, options) {
  return db.objectStoreNames.contains(name) ? null : db.createObjectStore(name, options);
}

function ensureIndex(store, name, keyPath, options = {}) {
  if (store && !store.indexNames.contains(name)) store.createIndex(name, keyPath, options);
}

function recordMigration(tx, fromVersion, toVersion, migrationId) {
  tx.objectStore(STORE.migrations).put({
    id: migrationId, fromVersion, toVersion, appliedAt: new Date().toISOString(),
  });
}

function createCategoryStores(db) {
  const categories = ensureStore(db, STORE.categories, { keyPath: "id" });
  ensureIndex(categories, "by_type", "type");
  ensureIndex(categories, "by_status", "status");
  ensureIndex(categories, "by_parent", "parentCategoryId");
  ensureIndex(categories, "by_type_status", ["type", "status"]);
  ensureIndex(categories, "by_type_name", ["type", "normalizedName"], { unique: true });

  const history = ensureStore(db, STORE.categoryHistory, { keyPath: "id" });
  ensureIndex(history, "by_category_version", ["categoryId", "categoryVersion"], { unique: true });

  const operations = ensureStore(db, STORE.operations, { keyPath: "operationId" });
  ensureIndex(operations, "by_aggregate", "aggregateId");

  const audit = ensureStore(db, STORE.audit, { keyPath: "eventId" });
  ensureIndex(audit, "by_aggregate_sequence", ["aggregateId", "sequenceNumber"], { unique: true });
  ensureIndex(audit, "by_operation", "operationId");
}

function seedSystemCategories(tx) {
  const store = tx.objectStore(STORE.categories);
  for (const category of SYSTEM_CATEGORIES) {
    store.put({
      ...category,
      origin: "system",
      normalizedName: categoryNameKey(category.name),
      status: "active",
      parentCategoryId: undefined,
      categoryVersion: 1,
      catalogVersion: 1,
      createdAt: "2026-12-14T00:00:00.000Z",
      updatedAt: "2026-12-14T00:00:00.000Z",
    });
  }
}

function migrateLegacyDrafts(tx) {
  if (!tx.db.objectStoreNames.contains(STORE.drafts)) return;
  const drafts = tx.objectStore(STORE.drafts);
  const categories = tx.objectStore(STORE.categories);
  const quarantine = tx.objectStore(STORE.quarantine);
  const request = drafts.openCursor();

  request.onsuccess = () => {
    const cursor = request.result;
    if (!cursor) return;
    const draft = cursor.value;
    if (draft.type === "transfer" || !draft.categoryId) {
      cursor.continue();
      return;
    }

    const originalCategoryId = String(draft.categoryId);
    const categoryRequest = categories.get(originalCategoryId);
    categoryRequest.onsuccess = () => {
      const category = categoryRequest.result;
      if (category && category.type === draft.type) {
        cursor.update({
          ...draft,
          categoryType: category.type,
          categoryNameSnapshot: category.name,
          categoryVersionSnapshot: category.categoryVersion,
          categoryResolution: "resolved",
          legacyOriginalCategoryId: originalCategoryId,
        });
      } else {
        const quarantineId = `migration-v3-v4:${draft.id}`;
        cursor.update({
          ...draft,
          legacyOriginalCategoryId: originalCategoryId,
          categoryResolution: "unresolved",
          categoryResolutionReason: "LEGACY_CATEGORY_REFERENCE_UNRESOLVED",
        });
        quarantine.put({
          id: quarantineId,
          sourceAggregateId: draft.id,
          sourceDraftId: draft.id,
          originalCategoryId,
          ...(typeof draft.categoryNameSnapshot === "string"
            ? { sourceCategorySnapshot: draft.categoryNameSnapshot }
            : {}),
          migrationId: "schema-3-to-4",
          sourceSchemaVersion: 3,
          reasonCode: "LEGACY_CATEGORY_REFERENCE_UNRESOLVED",
          recoveryStatus: "QUARANTINED",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      }
      cursor.continue();
    };
  };
}

export function applySchemaUpgrade(db, tx, oldVersion, newVersion, migrationHook) {
  if (oldVersion < 1 && newVersion >= 1) {
    ensureStore(db, STORE.metadata, { keyPath: "key" });
    ensureStore(db, STORE.migrations, { keyPath: "id" });
    const outbox = ensureStore(db, STORE.outbox, { keyPath: "commandId" });
    ensureIndex(outbox, "by_status", "status");
    ensureIndex(outbox, "by_created_at", "createdAt");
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
    ensureIndex(drafts, "by_type", "type");
    ensureIndex(drafts, "by_status", "status");
    ensureIndex(drafts, "by_created_at", "createdAt");
    recordMigration(tx, 2, 3, "schema-2-to-3");
    if (migrationHook) migrationHook({ db, tx, oldVersion, newVersion });
  }
  if (oldVersion < 4 && newVersion >= 4) {
    createCategoryStores(db);
    seedSystemCategories(tx);
    migrateLegacyDrafts(tx);
    recordMigration(tx, 3, 4, "schema-3-to-4");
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
    request.onupgradeneeded = () => {
      try {
        applySchemaUpgrade(request.result, request.transaction, request.oldVersion, request.newVersion, migrationHook);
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
