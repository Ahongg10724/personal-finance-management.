import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import { openDatabase, DATABASE_VERSION } from "../../src/storage/database.js";
import { createAccountRepository } from "../../src/domain/accounts.js";
import { createTransactionDraftRepository } from "../../src/domain/transaction-drafts.js";

let seq = 0;
const options = { idFactory: () => `id-${++seq}`, now: () => "2026-12-13T00:00:00.000Z" };
function uniqueName() { return `p2-${Date.now()}-${Math.random()}`; }
function deleteDatabase(name) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("DELETE_BLOCKED"));
  });
}
async function setup(name = uniqueName()) {
  const db = await openDatabase({ name });
  const accounts = createAccountRepository(db, options);
  const drafts = createTransactionDraftRepository(db, accounts, options);
  return { db, accounts, drafts, name };
}

test("P2 account and draft stores remain available in schema v4", async () => {
  const { db } = await setup();
  assert.equal(db.version, DATABASE_VERSION);
  assert.equal(db.objectStoreNames.contains("accounts"), true);
  assert.equal(db.objectStoreNames.contains("transaction_drafts"), true);
  db.close();
});

test("account create, update, archive and reload persist locally", async () => {
  const { db, accounts } = await setup();
  const account = await accounts.create({ name: "Cash", type: "cash", currency: "IDR" });
  assert.equal((await accounts.get(account.id)).name, "Cash");
  const updated = await accounts.update(account.id, { name: "Petty Cash" });
  assert.equal(updated.name, "Petty Cash");
  await accounts.archive(account.id);
  assert.equal((await accounts.list()).length, 0);
  assert.equal((await accounts.list({ includeArchived: true }))[0].status, "archived");
  db.close();
});

test("income and expense drafts persist with required category and account", async () => {
  const { db, accounts, drafts } = await setup();
  const account = await accounts.create({ name: "Bank", type: "bank", currency: "IDR" });
  const income = await drafts.create({ type: "income", amount: "125000", currency: "IDR", categoryId: "sys-income-salary-v1", accountId: account.id });
  const expense = await drafts.create({ type: "expense", amount: "25000.50", currency: "IDR", categoryId: "sys-expense-food-v1", accountId: account.id });
  assert.equal((await drafts.get(income.id)).status, "draft");
  assert.equal((await drafts.list({ type: "expense" }))[0].amount, "25000.50");
  assert.equal((await drafts.get(expense.id)).categoryId, "sys-expense-food-v1");
  db.close();
});

test("transfer requires distinct active same-currency accounts", async () => {
  const { db, accounts, drafts } = await setup();
  const a = await accounts.create({ name: "A", type: "bank", currency: "IDR" });
  const b = await accounts.create({ name: "B", type: "e_wallet", currency: "IDR" });
  const transfer = await drafts.create({ type: "transfer", amount: "50000", currency: "IDR", sourceAccountId: a.id, destinationAccountId: b.id });
  assert.equal((await drafts.get(transfer.id)).destinationAccountId, b.id);
  await assert.rejects(drafts.create({ type: "transfer", amount: "10", currency: "IDR", sourceAccountId: a.id, destinationAccountId: a.id }), /INVALID_TRANSFER_ACCOUNTS/);
  db.close();
});

test("amount contract accepts positive integer and one or two decimals", async () => {
  const { db, accounts, drafts } = await setup();
  const account = await accounts.create({ name: "Cash", type: "cash", currency: "IDR" });
  for (const amount of ["1", "1000", "1000.5", "1000.50"]) {
    const draft = await drafts.create({ type: "expense", amount, currency: "IDR", categoryId: "sys-expense-food-v1", accountId: account.id });
    assert.equal(draft.amount, amount);
  }
  db.close();
});

test("amount contract rejects zero, negative, malformed, separators and exponent notation", async () => {
  const { db, accounts, drafts } = await setup();
  const account = await accounts.create({ name: "Cash", type: "cash", currency: "IDR" });
  for (const amount of ["0", "0.0", "0.00", "-1", "-1.00", "10.999", "01", "1,000", "1.000,50", "1e3", " 10", "10 "]) {
    await assert.rejects(
      drafts.create({ type: "expense", amount, currency: "IDR", categoryId: "sys-expense-food-v1", accountId: account.id }),
      /INVALID_AMOUNT/,
      `expected ${amount} to be rejected`,
    );
  }
  db.close();
});

test("invalid currency, missing category and invalid account links are rejected", async () => {
  const { db, accounts, drafts } = await setup();
  const idr = await accounts.create({ name: "Cash", type: "cash", currency: "IDR" });
  await assert.rejects(drafts.create({ type: "expense", amount: "10", currency: "ZZZ", categoryId: "sys-expense-food-v1", accountId: idr.id }), /INVALID_CURRENCY/);
  await assert.rejects(drafts.create({ type: "expense", amount: "10", currency: "IDR", accountId: idr.id }), /CATEGORY_REQUIRED/);
  await assert.rejects(drafts.create({ type: "income", amount: "10", currency: "USD", categoryId: "sys-income-salary-v1", accountId: idr.id }), /ACCOUNT_CURRENCY_MISMATCH/);
  await accounts.archive(idr.id);
  await assert.rejects(drafts.create({ type: "income", amount: "10", currency: "IDR", categoryId: "sys-income-salary-v1", accountId: idr.id }), /ACCOUNT_NOT_ACTIVE/);
  db.close();
});

test("draft update preserves ID and createdAt and rejects immutable fields", async () => {
  const db = await openDatabase({ name: uniqueName() });
  const accounts = createAccountRepository(db, options);
  let clock = 0;
  const drafts = createTransactionDraftRepository(db, accounts, {
    ...options,
    now: () => new Date(Date.parse("2026-12-13T00:00:00.000Z") + clock++ * 1000).toISOString(),
  });
  const account = await accounts.create({ name: "Cash", type: "cash", currency: "IDR" });
  const draft = await drafts.create({ type: "income", amount: "100", currency: "IDR", categoryId: "sys-income-other-v1", accountId: account.id });
  const updated = await drafts.update(draft.id, { amount: "200", note: "updated" });
  assert.equal(updated.id, draft.id);
  assert.equal(updated.createdAt, draft.createdAt);
  assert.equal(updated.status, "draft");
  assert.equal(updated.amount, "200");
  assert.ok(Date.parse(updated.updatedAt) > Date.parse(draft.createdAt));
  assert.equal((await drafts.list()).length, 1);
  await assert.rejects(drafts.update(draft.id, { id: "replacement-id" }), /IMMUTABLE_DRAFT_FIELD:id/);
  await assert.rejects(drafts.update(draft.id, { createdAt: "2000-01-01T00:00:00.000Z" }), /IMMUTABLE_DRAFT_FIELD:createdAt/);
  await assert.rejects(drafts.update(draft.id, { status: "posted" }), /IMMUTABLE_DRAFT_FIELD:status/);
  await assert.rejects(drafts.update(draft.id, { unexpected: true }), /DRAFT_FIELD_NOT_UPDATABLE:unexpected/);
  assert.equal((await drafts.get(draft.id)).createdAt, draft.createdAt);
  assert.equal((await drafts.list()).length, 1);
  assert.equal(await drafts.delete(draft.id), true);
  assert.equal(await drafts.get(draft.id), null);
  db.close();
});

test("account and transaction draft survive database close and reopen", async () => {
  const name = uniqueName();
  const first = await setup(name);
  const account = await first.accounts.create({ name: "Reopen Cash", type: "cash", currency: "IDR" });
  const draft = await first.drafts.create({ type: "expense", amount: "345.67", currency: "IDR", categoryId: "sys-expense-food-v1", accountId: account.id, note: "reopen-check" });
  first.db.close();

  const reopened = await setup(name);
  try {
    const storedAccount = await reopened.accounts.get(account.id);
    const storedDraft = await reopened.drafts.get(draft.id);
    assert.equal(storedAccount.name, "Reopen Cash");
    assert.equal(storedDraft.id, draft.id);
    assert.equal(storedDraft.accountId, account.id);
    assert.equal(storedDraft.amount, "345.67");
    assert.equal(storedDraft.currency, "IDR");
    assert.equal(storedDraft.status, "draft");
    assert.equal(storedDraft.note, "reopen-check");
  } finally {
    reopened.db.close();
    await deleteDatabase(name);
  }
});
