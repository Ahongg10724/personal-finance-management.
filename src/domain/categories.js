const STORES = Object.freeze({
  categories: "categories",
  history: "category_name_history",
  operations: "operation_registry",
  audit: "transaction_audit_events",
});

const TYPES = new Set(["income", "expense"]);
const SYSTEM_PREFIX = "sys-";

function normalizeName(value) {
  if (typeof value !== "string") throw new Error("INVALID_CATEGORY_NAME");
  const name = value.normalize("NFC").trim().replace(/\\s+/gu, " ");
  if (!name || name.length > 80) throw new Error("INVALID_CATEGORY_NAME");
  return name;
}

function normalizedKey(value) {
  return normalizeName(value).toLowerCase();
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

function request(request, code) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => reject(request.error ?? new Error(code));
  });
}

function requireOperation(operation) {
  if (!operation || typeof operation.operationId !== "string" || !operation.operationId.trim()) {
    throw new Error("OPERATION_ID_REQUIRED");
  }
}

function execute(db, {
  operationId, operationType, aggregateId, payload, stores, mutate,
}) {
  requireOperation({ operationId });
  const payloadFingerprint = fingerprint({ operationType, payload });
  return new Promise((resolve, reject) => {
    const tx = db.transaction([...new Set([...stores, STORES.operations, STORES.audit])], "readwrite");
    const registry = tx.objectStore(STORES.operations);
    const audit = tx.objectStore(STORES.audit);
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

      try {
        const complete = (value, eventPayload = payload) => {
          result = value;
          const auditRead = audit.getAll();
          auditRead.onerror = () => { failure = auditRead.error ?? new Error("AUDIT_READ_FAILED"); tx.abort(); };\n          auditRead.onsuccess = () => {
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
        };
        mutate(tx, complete, (error) => {
          failure = error instanceof Error ? error : new Error(String(error));
          tx.abort();
        });
      } catch (error) {
        failure = error;
        tx.abort();
      }
    };

    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure ?? tx.error ?? new Error("CATEGORY_OPERATION_ABORTED"));
    tx.onerror = () => { failure ??= tx.error ?? new Error("CATEGORY_OPERATION_FAILED"); };
  });
}

function getChildren(store, parentId, callback) {
  const req = store.index("by_parent").getAll(parentId);
  req.onsuccess = () => callback(req.result ?? []);
}

function assertUserCategory(category) {
  if (!category) throw new Error("CATEGORY_NOT_FOUND");
  if (category.origin === "system" || category.id.startsWith(SYSTEM_PREFIX)) {
    throw new Error("SYSTEM_CATEGORY_IMMUTABLE");
  }
}

export function createCategoryRepository(db, {
  idFactory = () => crypto.randomUUID(),
  now = () => new Date().toISOString(),
} = {}) {
  return {
    create(input, operation) {
      if (!input || !TYPES.has(input.type)) throw new Error("INVALID_CATEGORY_TYPE");
      const name = normalizeName(input.name);
      const parentCategoryId = input.parentCategoryId ?? null;
      const id = idFactory();
      const timestamp = now();
      const category = {
        id, type: input.type, name, normalizedName: normalizedKey(name),
        origin: "user", status: "active", parentCategoryId: parentCategoryId ?? undefined,
        categoryVersion: 1, createdAt: timestamp, updatedAt: timestamp,
      };
      return execute(db, {
        ...operation, operationType: "CATEGORY_CREATED", aggregateId: id,
        payload: { type: category.type, name: category.name, parentCategoryId }, stores: [STORES.categories, STORES.history],
        mutate: (tx, complete, fail) => {
          const store = tx.objectStore(STORES.categories);
          const insert = () => {
            const add = store.add(category);
            add.onsuccess = () => {\n              tx.objectStore(STORES.history).add({\n                id: `${id}:v1`, categoryId: id, categoryVersion: 1, name: category.name,\n                normalizedName: category.normalizedName, operationId: operation.operationId, changedAt: timestamp,\n              });\n              complete(category);\n            };
            add.onerror = () => fail(add.error ?? new Error("CATEGORY_CREATE_FAILED"));
          };
          if (!parentCategoryId) { insert(); return; }
          const parentRequest = store.get(parentCategoryId);
          parentRequest.onsuccess = () => {
            const parent = parentRequest.result;
            if (!parent || parent.status !== "active" || parent.parentCategoryId) {
              fail(new Error("INVALID_CATEGORY_PARENT")); return;
            }
            if (parent.type !== category.type) { fail(new Error("CATEGORY_PARENT_TYPE_MISMATCH")); return; }
            insert();
          };
          parentRequest.onerror = () => fail(parentRequest.error);
        },
      });
    },

    get(id) {
      return request(db.transaction(STORES.categories, "readonly").objectStore(STORES.categories).get(id), "CATEGORY_READ_FAILED");
    },

    list({ type, status = "active", includeArchived = false } = {}) {
      return request(db.transaction(STORES.categories, "readonly").objectStore(STORES.categories).getAll(), "CATEGORY_LIST_FAILED")
        .then((items) => items.filter((item) =>
          (!type || item.type === type) && (includeArchived || item.status === status)));
    },

    rename(id, nextName, operation) {
      const name = normalizeName(nextName);
      return execute(db, {
        ...operation, operationType: "CATEGORY_RENAMED", aggregateId: id,
        payload: { categoryId: id, name }, stores: [STORES.categories, STORES.history],
        mutate: (tx, complete, fail) => {
          const store = tx.objectStore(STORES.categories);
          const read = store.get(id);
          read.onsuccess = () => {
            const current = read.result;
            try { assertUserCategory(current); } catch (error) { fail(error); return; }
            const next = { ...current, name, normalizedName: normalizedKey(name), categoryVersion: current.categoryVersion + 1, updatedAt: now() };
            const write = store.put(next);
            write.onsuccess = () => {
              tx.objectStore(STORES.history).add({
                id: `${id}:v${next.categoryVersion}`, categoryId: id,
                categoryVersion: next.categoryVersion, name: next.name,
                normalizedName: next.normalizedName, operationId: operation.operationId,
                changedAt: now(),
              });
              complete(next);
            };
            write.onerror = () => fail(write.error);
          };
          read.onerror = () => fail(read.error);
        },
      });
    },

    archive(id, operation) {
      return execute(db, {
        ...operation, operationType: "CATEGORY_ARCHIVED", aggregateId: id,
        payload: { categoryId: id }, stores: [STORES.categories],
        mutate: (tx, complete, fail) => {
          const store = tx.objectStore(STORES.categories);
          const read = store.get(id);
          read.onsuccess = () => {
            const parent = read.result;
            try { assertUserCategory(parent); } catch (error) { fail(error); return; }
            if (parent.status !== "active") { fail(new Error("CATEGORY_NOT_ACTIVE")); return; }
            const archiveGroupId = operation.operationId;
            getChildren(store, id, (children) => {
              const affected = [parent, ...children.filter((child) => child.status === "active")];
              for (const item of affected) {
                store.put({ ...item, status: "archived", archiveGroupId, archivedAt: now(), updatedAt: now() });
              }
              complete({ categoryId: id, archiveGroupId, affectedCategoryIds: affected.map((item) => item.id), status: "COMPLETED" });
            });
          };
          read.onerror = () => fail(read.error);
        },
      });
    },

    restore(id, childIds = [], operation) {
      const selected = [...new Set(childIds)];
      return execute(db, {
        ...operation, operationType: "CATEGORY_RESTORED", aggregateId: id,
        payload: { categoryId: id, childIds: selected }, stores: [STORES.categories],
        mutate: (tx, complete, fail) => {
          const store = tx.objectStore(STORES.categories);
          const read = store.get(id);
          read.onsuccess = () => {
            const parent = read.result;
            try { assertUserCategory(parent); } catch (error) { fail(error); return; }
            if (parent.status !== "archived" || parent.parentCategoryId) {
              fail(new Error("CATEGORY_NOT_RESTORABLE")); return;
            }
            const group = parent.archiveGroupId;
            const restored = [{ ...parent, status: "active", updatedAt: now() }];
            const loadSelected = (index) => {
              if (index >= selected.length) {
                for (const item of restored) store.put(item);
                complete({ categoryId: id, restoredCategoryIds: restored.map((item) => item.id) });
                return;
              }
              const childRequest = store.get(selected[index]);
              childRequest.onsuccess = () => {
                const child = childRequest.result;
                if (!child || child.parentCategoryId !== id || child.archiveGroupId !== group || child.status !== "archived") {
                  fail(new Error("CATEGORY_CHILD_NOT_RESTORABLE")); return;
                }
                restored.push({ ...child, status: "active", updatedAt: now() });
                loadSelected(index + 1);
              };
              childRequest.onerror = () => fail(childRequest.error);
            };
            loadSelected(0);
          };
          read.onerror = () => fail(read.error);
        },
      });
    },

    reparent(id, parentCategoryId, operation) {
      return execute(db, {
        ...operation, operationType: "CATEGORY_REPARENTED", aggregateId: id,
        payload: { categoryId: id, parentCategoryId }, stores: [STORES.categories],
        mutate: (tx, complete, fail) => {
          const store = tx.objectStore(STORES.categories);
          const read = store.get(id);
          read.onsuccess = () => {
            const category = read.result;
            try { assertUserCategory(category); } catch (error) { fail(error); return; }
            if (category.parentCategoryId) { fail(new Error("CATEGORY_ALREADY_CHILD")); return; }
            getChildren(store, id, (children) => {
              if (children.some((child) => child.status === "active")) {
                fail(new Error("CATEGORY_HAS_ACTIVE_CHILDREN")); return;
              }
              const parentRequest = store.get(parentCategoryId);
              parentRequest.onsuccess = () => {
                const parent = parentRequest.result;
                if (!parent || parent.status !== "active" || parent.parentCategoryId || parent.type !== category.type) {
                  fail(new Error("INVALID_CATEGORY_PARENT")); return;
                }
                const next = { ...category, parentCategoryId, updatedAt: now() };
                const write = store.put(next);
                write.onsuccess = () => complete(next);
                write.onerror = () => fail(write.error);
              };
              parentRequest.onerror = () => fail(parentRequest.error);
            });
          };
          read.onerror = () => fail(read.error);
        },
      });
    },
  };
}
