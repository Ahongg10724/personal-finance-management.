const STORE = "transaction_drafts";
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

export function validateTransactionDraft(input, { getAccount }) {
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

async function validateAccountLinks(input, getAccount) {
  const ids = input.type === "transfer"
    ? [input.sourceAccountId, input.destinationAccountId]
    : [input.accountId];
  const accounts = await Promise.all(ids.map((id) => getAccount(id)));
  if (accounts.some((account) => !account || account.status !== "active")) throw new Error("ACCOUNT_NOT_ACTIVE");
  if (accounts.some((account) => account.currency !== input.currency)) throw new Error("ACCOUNT_CURRENCY_MISMATCH");
  return accounts;
}

function requestResult(request, code) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => reject(request.error ?? new Error(code));
  });
}

export function createTransactionDraftRepository(db, accountRepository, {
  idFactory = () => crypto.randomUUID(), now = () => new Date().toISOString(),
} = {}) {
  const getAccount = (id) => accountRepository.get(id);
  return {
    async create(input) {
      const normalized = validateTransactionDraft(input, { getAccount });
      await validateAccountLinks(input, getAccount);
      const timestamp = now();
      const draft = {
        id: idFactory(), type: input.type, ...normalized, currency: input.currency,
        accountId: input.type === "transfer" ? null : input.accountId ?? null,
        sourceAccountId: input.type === "transfer" ? input.sourceAccountId : null,
        destinationAccountId: input.type === "transfer" ? input.destinationAccountId : null,
        occurredAt: input.occurredAt ?? timestamp, note: String(input.note ?? "").trim(),
        status: "draft", createdAt: timestamp, updatedAt: timestamp,
      };
      await requestResult(db.transaction(STORE, "readwrite").objectStore(STORE).add(draft), "DRAFT_CREATE_FAILED");
      return draft;
    },
    async get(id) {
      return requestResult(db.transaction(STORE, "readonly").objectStore(STORE).get(id), "DRAFT_READ_FAILED");
    },
    async list({ type } = {}) {
      const all = await requestResult(db.transaction(STORE, "readonly").objectStore(STORE).getAll(), "DRAFT_LIST_FAILED");
      return type ? all.filter((draft) => draft.type === type) : all;
    },
    async update(id, changes) {
      if (!changes || typeof changes !== "object" || Array.isArray(changes)) {
        throw new Error("INVALID_DRAFT_CHANGES");
      }
      for (const field of IMMUTABLE_FIELDS) {
        if (Object.prototype.hasOwnProperty.call(changes, field)) {
          throw new Error(`IMMUTABLE_DRAFT_FIELD:${field}`);
        }
      }
      for (const field of Object.keys(changes)) {
        if (!UPDATE_FIELDS.has(field)) throw new Error(`DRAFT_FIELD_NOT_UPDATABLE:${field}`);
      }
      const current = await this.get(id);
      if (!current) throw new Error("DRAFT_NOT_FOUND");
      const candidate = { ...current, ...changes, id: current.id, createdAt: current.createdAt, status: "draft" };
      const normalized = validateTransactionDraft(candidate, { getAccount });
      await validateAccountLinks(candidate, getAccount);
      const next = { ...candidate, ...normalized, updatedAt: now() };
      await requestResult(db.transaction(STORE, "readwrite").objectStore(STORE).put(next), "DRAFT_UPDATE_FAILED");
      return next;
    },
    async delete(id) {
      const current = await this.get(id);
      if (!current) return false;
      await requestResult(db.transaction(STORE, "readwrite").objectStore(STORE).delete(id), "DRAFT_DELETE_FAILED");
      return true;
    },
  };
}
