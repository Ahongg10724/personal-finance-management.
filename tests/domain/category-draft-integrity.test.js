import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import { openDatabase } from "../../src/storage/database.js";
import { createAccountRepository } from "../../src/domain/accounts.js";
import { createCategoryRepository } from "../../src/domain/categories.js";
import { createTransactionDraftRepository } from "../../src/domain/transaction-drafts.js";

let sequence = 0;
async function setup() {
  const db = await openDatabase({ name: `draft-category-${Date.now()}-${++sequence}` });
  let accountId = 0;
  let categoryId = 0;
  let draftId = 0;
  const accounts = createAccountRepository(db, { idFactory: () => `account-${++accountId}` });
  const categories = createCategoryRepository(db, { idFactory: () => `category-${++categoryId}` });
  const drafts = createTransactionDraftRepository(db, accounts, {
    idFactory: () => `draft-${++draftId}`,
    operationIdFactory: () => `draft-operation-${draftId}`,
  });
  const account = await accounts.create({ name: "Kas", type: "cash", currency: "IDR" });
  const category = await categories.create({ type: "expense", name: "Santap Siang" }, { operationId: "category-create" });
  return { db, accounts, categories, drafts, account, category };
}

test("draft creation validates category and stores immutable category snapshot", async () => {
  const { db, drafts, account, category, categories } = await setup();
  const draft = await drafts.create({
    type: "expense", amount: "25000", currency: "IDR",
    accountId: account.id, categoryId: category.id, note: "Makan siang",
  }, { operationId: "draft-create-1" });
  assert.equal(draft.categoryId, category.id);
  assert.equal(draft.categoryType, "expense");
  assert.equal(draft.categoryNameSnapshot, "Santap Siang");
  assert.equal(draft.categoryVersionSnapshot, 1);
  await categories.rename(category.id, "Konsumsi", { operationId: "category-rename" });
  const persisted = await drafts.get(draft.id);
  assert.equal(persisted.categoryNameSnapshot, "Santap Siang");
  assert.equal(persisted.categoryVersionSnapshot, 1);
  db.close();
});

test("draft creation rejects missing, inactive, or wrong-type category atomically", async () => {
  const { db, drafts, account, category, categories } = await setup();
  await assert.rejects(drafts.create({
    type: "expense", amount: "100", currency: "IDR", accountId: account.id, categoryId: "missing",
  }, { operationId: "draft-missing-category" }), /CATEGORY_NOT_FOUND_OR_TYPE_MISMATCH/);
  await categories.archive(category.id, { operationId: "category-archive" });
  await assert.rejects(drafts.create({
    type: "expense", amount: "100", currency: "IDR", accountId: account.id, categoryId: category.id,
  }, { operationId: "draft-inactive-category" }), /CATEGORY_NOT_FOUND_OR_TYPE_MISMATCH|CATEGORY_NOT_ACTIVE/);
  assert.equal((await drafts.list()).length, 0);
  db.close();
});

test("draft create validates account and category inside the coordinated transaction", async () => {
  const { db, drafts, account, category, accounts } = await setup();
  await accounts.archive(account.id);
  await assert.rejects(drafts.create({
    type: "expense", amount: "100", currency: "IDR", accountId: account.id, categoryId: category.id,
  }, { operationId: "draft-inactive-account" }), /ACCOUNT_NOT_ACTIVE/);
  assert.equal((await drafts.list()).length, 0);
  db.close();
});

test("explicit category reselection refreshes snapshot while ordinary edits preserve it", async () => {
  const { db, drafts, account, category, categories } = await setup();
  const draft = await drafts.create({
    type: "expense", amount: "100", currency: "IDR", accountId: account.id, categoryId: category.id,
  }, { operationId: "draft-create-2" });
  await categories.rename(category.id, "Konsumsi", { operationId: "category-rename-2" });
  const unchanged = await drafts.update(draft.id, { note: "catatan" }, { operationId: "draft-update-note" });
  assert.equal(unchanged.categoryNameSnapshot, "Santap Siang");
  const refreshed = await drafts.update(draft.id, { categoryId: category.id }, { operationId: "draft-reselect-category" });
  assert.equal(refreshed.categoryNameSnapshot, "Konsumsi");
  assert.equal(refreshed.categoryVersionSnapshot, 2);
  db.close();
});

test("same draft operation retry returns original draft and fingerprint conflict is rejected", async () => {
  const { db, drafts, account, category } = await setup();
  const input = { type: "expense", amount: "100", currency: "IDR", accountId: account.id, categoryId: category.id };
  const first = await drafts.create(input, { operationId: "draft-idempotent" });
  const retry = await drafts.create(input, { operationId: "draft-idempotent" });
  assert.deepEqual(retry, first);
  await assert.rejects(
    drafts.create({ ...input, amount: "200" }, { operationId: "draft-idempotent" }),
    /OPERATION_FINGERPRINT_CONFLICT/,
  );
  assert.equal((await drafts.list()).length, 1);
  db.close();
});

test("transfer drafts remain category-free", async () => {
  const { db, drafts, account, accounts } = await setup();
  const destination = await accounts.create({ name: "Bank", type: "bank", currency: "IDR" });
  const draft = await drafts.create({
    type: "transfer", amount: "100", currency: "IDR",
    sourceAccountId: account.id, destinationAccountId: destination.id,
  }, { operationId: "transfer-draft" });
  assert.equal(draft.categoryId, null);
  assert.equal(draft.categoryNameSnapshot, null);
  db.close();
});
