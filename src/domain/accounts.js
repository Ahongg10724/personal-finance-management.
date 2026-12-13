const STORE = "accounts";
const ACCOUNT_TYPES = new Set(["cash", "bank", "e_wallet", "other"]);
const CURRENCIES = new Set(["IDR", "USD", "EUR", "SGD", "MYR", "AUD", "JPY", "CNY", "GBP"]);

function validateAccount(input) {
  if (!input || typeof input !== "object") throw new Error("INVALID_ACCOUNT");
  const name = String(input.name ?? "").trim();
  if (!name || name.length > 80) throw new Error("INVALID_ACCOUNT_NAME");
  if (!ACCOUNT_TYPES.has(input.type)) throw new Error("INVALID_ACCOUNT_TYPE");
  if (!CURRENCIES.has(input.currency)) throw new Error("INVALID_CURRENCY");
  if (!["active", "archived"].includes(input.status ?? "active")) throw new Error("INVALID_ACCOUNT_STATUS");
  return { name, type: input.type, currency: input.currency, status: input.status ?? "active" };
}

function requestResult(request, code) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => reject(request.error ?? new Error(code));
  });
}

export function createAccountRepository(db, { idFactory = () => crypto.randomUUID(), now = () => new Date().toISOString() } = {}) {
  return {
    async create(input) {
      const account = { id: idFactory(), ...validateAccount(input), createdAt: now(), updatedAt: now() };
      await requestResult(db.transaction(STORE, "readwrite").objectStore(STORE).add(account), "ACCOUNT_CREATE_FAILED");
      return account;
    },
    async get(id) {
      return requestResult(db.transaction(STORE, "readonly").objectStore(STORE).get(id), "ACCOUNT_READ_FAILED");
    },
    async list({ includeArchived = false } = {}) {
      const all = await requestResult(db.transaction(STORE, "readonly").objectStore(STORE).getAll(), "ACCOUNT_LIST_FAILED");
      return includeArchived ? all : all.filter((item) => item.status === "active");
    },
    async update(id, changes) {
      const current = await this.get(id);
      if (!current) throw new Error("ACCOUNT_NOT_FOUND");
      const next = { ...current, ...validateAccount({ ...current, ...changes }), updatedAt: now() };
      await requestResult(db.transaction(STORE, "readwrite").objectStore(STORE).put(next), "ACCOUNT_UPDATE_FAILED");
      return next;
    },
    async archive(id) { return this.update(id, { status: "archived" }); },
  };
}
