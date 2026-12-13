import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import { openDatabase, DATABASE_VERSION } from "../../src/storage/database.js";
import { createAccountRepository } from "../../src/domain/accounts.js";
import { createTransactionDraftRepository } from "../../src/domain/transaction-drafts.js";

let seq = 0;
const options = { idFactory: () => `id-${++seq}`, now: () => "2026-12-13T00:00:00.000Z" };
async function setup() {
  const db = await openDatabase({ name: `p2-${Date.now()}-${Math.random()}` });
  const accounts = createAccountRepository(db, options);
  const drafts = createTransactionDraftRepository(db, accounts, options);
  return { db, accounts, drafts };
}

test("P2 schema v3 creates account and draft stores", async () => {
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
  const income = await drafts.create({ type: "income", amount: "125000", currency: "IDR", categoryId: "salary", accountId: account.id });
  const expense = await drafts.create({ type: "expense", amount: "25000.50", currency: "IDR", categoryId: "food", accountId: account.id });
  assert.equal((await drafts.get(income.id)).status, "draft");
  assert.equal((await drafts.list({ type: "expense" }))[0].amount, "25000.50");
  assert.equal((await drafts.get(expense.id)).categoryId, "food");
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

test("invalid amount, currency, category and account links are rejected", async () => {
  const { db, accounts, drafts } = await setup();
  const idr = await accounts.create({ name: "Cash", type: "cash", currency: "IDR" });
  await assert.rejects(drafts.create({ type: "expense", amount: "0", currency: "IDR", categoryId: "food", accountId: idr.id }), /INVALID_AMOUNT/);
  await assert.rejects(drafts.create({ type: "expense", amount: "10.999", currency: "IDR", categoryId: "food", accountId: idr.id }), /INVALID_AMOUNT/);
  await assert.rejects(drafts.create({ type: "expense", amount: "10", currency: "ZZZ", categoryId: "food", accountId: idr.id }), /INVALID_CURRENCY/);
  await assert.rejects(drafts.create({ type: "expense", amount: "10", currency: "IDR", accountId: idr.id }), /CATEGORY_REQUIRED/);
  await assert.rejects(drafts.create({ type: "income", amount: "10", currency: "USD", categoryId: "salary", accountId: idr.id }), /ACCOUNT_CURRENCY_MISMATCH/);
  await accounts.archive(idr.id);
  await assert.rejects(drafts.create({ type: "income", amount: "10", currency: "IDR", categoryId: "salary", accountId: idr.id }), /ACCOUNT_NOT_ACTIVE/);
  db.close();
});

test("draft update and delete remain draft-only", async () => {
  const { db, accounts, drafts } = await setup();
  const account = await accounts.create({ name: "Cash", type: "cash", currency: "IDR" });
  const draft = await drafts.create({ type: "income", amount: "100", currency: "IDR", categoryId: "gift", accountId: account.id });
  const updated = await drafts.update(draft.id, { amount: "200", note: "updated" });
  assert.equal(updated.status, "draft");
  assert.equal(updated.amount, "200");
  assert.equal(await drafts.delete(draft.id), true);
  assert.equal(await drafts.get(draft.id), null);
  db.close();
});
