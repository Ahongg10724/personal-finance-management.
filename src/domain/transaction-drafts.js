const STORE = "transaction_drafts";
const ACCOUNT_STORE = "accounts";
const CATEGORY_STORE = "categories";
const OPERATION_STORE = "operation_registry";
const AUDIT_STORE = "transaction_audit_events";
const TYPES = new Set(["income", "expense", "transfer"]);
const CURRENCIES = new Set(["IDR", "USD", "EUR", "SGD", "MYR", "AUD", "JPY", "CNY", "GBP"]);
const AMOUNT = /^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/;
const ZERO_AMOUNT = /^0(?:\.0{1,2})?$/;
const UPDATE_FIELDS = new Set([
  "type", "amount", "currency", "categoryId", "accountId",
  "sourceAccountId", "destinationAccountId", "occurredAt", "note",
]);
const IMMUTABLE_FIELDS = new Set(["id", "createdAt", "status"]);

function validateAmount(value) {
  if (typeof value !== "string" || !AMOUNT.test(value) || ZERO_AMOUNT.test(value)) {
    throw new Error("INVALID_AMOUNT");
  }
  return value;
}

export function validateTransactionDraft(input) {
  if (!input || !TYPES.has(input.type)) throw new Error("INVALID_TRANSACTION_TYPE");
  if (!CURRENCIES.has(input.currency)) throw new Error("INVALID_CURRENCY");
  const amount = validateAmount(input.amount);
  const categoryId = input.categoryId == null ? null : String(input.categoryId).trim();
  if (input.type !== "transfer" && !categoryId) throw new Error("CATEGORY_REQUIRED");
  if (input.type === "transfer" && categoryId) throw new Error("TRANSFER_CATEGORY_NOT_ALLOWED");
  if (input.type === "transfer") {
    if (!input.sourceAccountId || !input.destinationAccountId || input.sourceAccountId === input.destinationAccountId) {
      throw new Error("INVALID_TRANSFER_ACCOUNTS");
    }
  } else if (!input.accountId) {
    throw new Error("ACCOUNT_REQUIRED");
  }
  return { amount, categoryId };
}

function stableValue(value) {
  if (Array.isArray(value)) return value.map(stableValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stableValue(value[key])]));
  }
  return value;
}

function fingerprint(value) {
  return JSON.stringify(stableValue(value));
}

function requestResult(request, code) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => reject(request.error ?? new Error(code));
  });
}

function activeAccounts(tx, input, callback, fail) {
  const ids = input.type === "transfer"
    ? [input.sourceAccountId, input.destinationAccountId]
    : [input.accountId];
  const store = tx.objectStore(ACCOUNT_STORE);
  const accounts = [];
  const next = (index) => {
    if (index >= ids.length) {
      if (accounts.some((account) => !account || account.status !== "active")) {
        fail(new Error("ACCOUNT_NOT_ACTIVE")); return;
      }
      if (accounts.some((account) => account.currency !== input.currency)) {
        fail(new Error("ACCOUNT_CURRENCY_MISMATCH")); return;
      }
      callback(accounts);
      return;
    }
    const read = store.get(ids[index]);
    read.onsuccess = () => { accounts.push(read.result ?? null); next(index + 1); };
    read.onerror = () => fail(read.error ?? new Error("ACCOUNT_READ_FAILED"));
  };
  next(0);
}

function resolveCategory(tx, input, current, callback, fail, forceSnapshotRefresh = false) {
  if (input.type === "transfer") {
    callback({ categoryId: null, categoryType: null, categoryNameSnapshot: null, categoryVersionSnapshot: null, categoryResolution: "resolved" });
    return;
  }
  const categoryId = String(input.categoryId ?? "").trim();
  const categoryStore = tx.objectStore(CATEGORY_STORE);
  const changed = !current || categoryId !== current.categoryId || forceSnapshotRefresh;
  const read = categoryStore.get(categoryId);
  read.onsuccess = () => {
    const category = read.result;
    if (!category || category.type !== input.type) {
      fail(new Error("CATEGORY_NOT_FOUND_OR_TYPE_MISMATCH")); return;
    }
    if (changed && category.status !== "active") {
      fail(new Error("CATEGORY_NOT_ACTIVE")); return;
    }
    if (category.parentCategoryId) {
      const parentRead = categoryStore.get(category.parentCategoryId);
      parentRead.onsuccess = () => {
        const parent = parentRead.result;
        if (!parent || parent.status !== "active" || parent.type !== category.type) {
          fail(new Error("CATEGORY_PARENT_NOT_ACTIVE"));
          return;
        }
        callback({
          categoryId,
          categoryType: category.type,
          categoryNameSnapshot: changed ? category.name : current.categoryNameSnapshot,
          categoryVersionSnapshot: changed ? category.categoryVersion : current.categoryVersionSnapshot,
          categoryResolution: "resolved",
        });
      };
      parentRead.onerror = () => fail(parentRead.error ?? new Error("CATEGORY_PARENT_READ_FAILED"));
      return;
    }
    callback({
      categoryId,
      categoryType: category.type,
      categoryNameSnapshot: changed ? category.name : current.categoryNameSnapshot,
      categoryVersionSnapshot: changed ? category.categoryVersion : current.categoryVersionSnapshot,
      categoryResolution: "resolved",
    });
  };
  read.onerror = () => fail(read.error ?? new Error("CATEGORY_READ_FAILED"));
}

function runMutation(db, {
  operationId, operationType, aggregateId, payload, mutate,
}) {
  const payloadFingerprint = fingerprint({ operationType, payload });
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE, ACCOUNT_STORE, CATEGORY_STORE, OPERATION_STORE, AUDIT_STORE], "readwrite");
    const registry = tx.objectStore(OPERATION_STORE);
    const audit = tx.objectStore(AUDIT_STORE);
    let result;
    let failure;

    const existingRequest = registry.get(operationId);
    existingRequest.onsuccess = () => {
      const existing = existingRequest.result;
      if (existing) {
        if (existing.payloadFingerprint !== payloadFingerprint) {
          failure = new Error("OPERATION_FINGERPRINT_CONFLICT");
          tx.abort();
          return;
        }
        result = existing.resultReference;
        return;
      }
      const complete = (value, eventPayload = payload) => {
        result = value;
        const auditRead = audit.getAll();
        auditRead.onsuccess = () => {
          const sequenceNumber = auditRead.result
            .filter((event) => event.aggregateId === aggregateId)
            .reduce((max, event) => Math.max(max, event.sequenceNumber), 0) + 1;
          audit.add({
            eventId: `${operationId}:event:1`,
            aggregateId,
            eventType: operationType,
            operationId,
            occurredAt: new Date().toISOString(),
            recordedAt: new Date().toISOString(),
            sequenceNumber,
            schemaVersion: 1,
            payload: eventPayload,
            relatedEventId: null,
          });
          registry.add({
            operationId,
            payloadFingerprint,
            fingerprintVersion: 1,
            aggregateId,
            operationType,
            outcomeState: "COMPLETED",
            resultReference: value,
            createdAt: new Date().toISOString(),
            completedAt: new Date().toISOString(),
          });
        };
        auditRead.onerror = () => { failure = auditRead.error; tx.abort(); };
      };
      try {
        mutate(tx, complete, (error) => {
          failure = error instanceof Error ? error : new Error(String(error));
          tx.abort();
        });
      } catch (error) {
        failure = error;
        tx.abort();
      }
    };
    existingRequest.onerror = () => { failure = existingRequest.error; tx.abort(); };
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure ?? tx.error ?? new Error("DRAFT_MUTATION_ABORTED"));
    tx.onerror = () => { failure ??= tx.error ?? new Error("DRAFT_MUTATION_FAILED"); };
  });
}

export function createTransactionDraftRepository(db, accountRepository, {
  idFactory = () => crypto.randomUUID(),
  operationIdFactory = () => crypto.randomUUID(),
  now = () => new Date().toISOString(),
} = {}) {
  return {
    create(input, operation = {}) {
      let normalized;
      try { normalized = validateTransactionDraft(input); }
      catch (error) { return Promise.reject(error); }
      const timestamp = now();
      const draftId = idFactory();
      const operationId = operation.operationId ?? operationIdFactory();
      const payload = { ...input, ...normalized };
      return runMutation(db, {
        operationId, operationType: "TRANSACTION_DRAFT_CREATED", aggregateId: draftId, payload,
        mutate: (tx, complete, fail) => {
          activeAccounts(tx, input, () => {
            resolveCategory(tx, input, null, (category) => {
              const draft = {
                id: draftId, type: input.type, ...normalized, ...category, currency: input.currency,
                accountId: input.type === "transfer" ? null : input.accountId ?? null,
                sourceAccountId: input.type === "transfer" ? input.sourceAccountId : null,
                destinationAccountId: input.type === "transfer" ? input.destinationAccountId : null,
                occurredAt: input.occurredAt ?? timestamp, note: String(input.note ?? "").trim(),
                status: "draft", createdAt: timestamp, updatedAt: timestamp,
              };
              const add = tx.objectStore(STORE).add(draft);
              add.onsuccess = () => complete(draft);
              add.onerror = () => fail(add.error ?? new Error("DRAFT_CREATE_FAILED"));
            }, fail);
          }, fail);
        },
      });
    },

    get(id) {
      return requestResult(db.transaction(STORE, "readonly").objectStore(STORE).get(id), "DRAFT_READ_FAILED");
    },

    async list({ type } = {}) {
      const all = await requestResult(db.transaction(STORE, "readonly").objectStore(STORE).getAll(), "DRAFT_LIST_FAILED");
      return type ? all.filter((draft) => draft.type === type) : all;
    },

    update(id, changes, operation = {}) {
      if (!changes || typeof changes !== "object" || Array.isArray(changes)) return Promise.reject(new Error("INVALID_DRAFT_CHANGES"));
      for (const field of IMMUTABLE_FIELDS) {
        if (Object.prototype.hasOwnProperty.call(changes, field)) return Promise.reject(new Error(`IMMUTABLE_DRAFT_FIELD:${field}`));
      }
      for (const field of Object.keys(changes)) {
        if (!UPDATE_FIELDS.has(field)) return Promise.reject(new Error(`DRAFT_FIELD_NOT_UPDATABLE:${field}`));
      }
      const operationId = operation.operationId ?? operationIdFactory();
      return runMutation(db, {
        operationId, operationType: "TRANSACTION_DRAFT_UPDATED", aggregateId: id, payload: { id, changes },
        mutate: (tx, complete, fail) => {
          const read = tx.objectStore(STORE).get(id);
          read.onsuccess = () => {
            const current = read.result;
            if (!current) { fail(new Error("DRAFT_NOT_FOUND")); return; }
            if (current.categoryResolution === "unresolved" && !Object.prototype.hasOwnProperty.call(changes, "categoryId")) {
              fail(new Error("DRAFT_CATEGORY_UNRESOLVED")); return;
            }
            const candidate = { ...current, ...changes, id: current.id, createdAt: current.createdAt, status: "draft" };
            let normalized;
            try { normalized = validateTransactionDraft(candidate); } catch (error) { fail(error); return; }
            activeAccounts(tx, candidate, () => {
              resolveCategory(tx, candidate, current, (category) => {
                const next = { ...candidate, ...normalized, ...category, updatedAt: now() };
                const write = tx.objectStore(STORE).put(next);
                write.onsuccess = () => complete(next);
                write.onerror = () => fail(write.error ?? new Error("DRAFT_UPDATE_FAILED"));
              }, fail, Object.prototype.hasOwnProperty.call(changes, "categoryId"));
            }, fail);
          };
          read.onerror = () => fail(read.error ?? new Error("DRAFT_READ_FAILED"));
        },
      });
    },

    async delete(id) {
      const current = await this.get(id);
      if (!current) return false;
      await requestResult(db.transaction(STORE, "readwrite").objectStore(STORE).delete(id), "DRAFT_DELETE_FAILED");
      return true;
    },
  };
}
