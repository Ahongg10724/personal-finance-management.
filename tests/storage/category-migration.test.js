import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import { openDatabase } from "../../src/storage/database.js";

let sequence = 0;
const uniqueName = () => `category-migration-${Date.now()}-${++sequence}`;

function read(db, storeName, key) {
  return new Promise((resolve, reject) => {
    const request = db.transaction(storeName, "readonly").objectStore(storeName).get(key);
    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => reject(request.error);
  });
}

test("v3 to v4 preserves drafts and quarantines unproven legacy category references", async () => {
  const name = uniqueName();
  const v3 = await openDatabase({ name, version: 3 });
  await new Promise((resolve, reject) => {
    const tx = v3.transaction("transaction_drafts", "readwrite");
    tx.objectStore("transaction_drafts").put({
      id: "legacy-unknown",
      type: "expense",
      categoryId: "legacy-category-unknown",
      amount: "125.00",
      currency: "IDR",
      status: "draft",
      createdAt: "2026-12-01T00:00:00.000Z",
    });
    tx.objectStore("transaction_drafts").put({
      id: "legacy-known",
      type: "expense",
      categoryId: "sys-expense-food-v1",
      amount: "50",
      currency: "IDR",
      status: "draft",
      createdAt: "2026-12-02T00:00:00.000Z",
    });
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  v3.close();

  const v4 = await openDatabase({ name });
  try {
    assert.equal(v4.version, 4);
    const unknown = await read(v4, "transaction_drafts", "legacy-unknown");
    assert.equal(unknown.id, "legacy-unknown");
    assert.equal(unknown.legacyOriginalCategoryId, "legacy-category-unknown");
    assert.equal(unknown.categoryResolution, "unresolved");
    assert.equal(unknown.categoryNameSnapshot, undefined);

    const quarantine = await read(v4, "quarantine", "migration-v3-v4:legacy-unknown");
    assert.equal(quarantine.sourceDraftId, "legacy-unknown");
    assert.equal(quarantine.originalCategoryId, "legacy-category-unknown");
    assert.equal(quarantine.recoveryStatus, "QUARANTINED");

    const known = await read(v4, "transaction_drafts", "legacy-known");
    assert.equal(known.categoryResolution, "resolved");
    assert.equal(known.categoryType, "expense");
    assert.equal(known.categoryNameSnapshot, "Makanan");
    assert.equal(known.categoryVersionSnapshot, 1);
    assert.equal(await read(v4, "quarantine", "migration-v3-v4:legacy-known"), null);
  } finally {
    v4.close();
    await new Promise((resolve, reject) => {
      const request = indexedDB.deleteDatabase(name);
      request.onsuccess = resolve;
      request.onerror = () => reject(request.error);
    });
  }
});

test("failed v3 to v4 migration aborts and leaves v3 database usable", async () => {
  const name = uniqueName();
  const v3 = await openDatabase({ name, version: 3 });
  await new Promise((resolve, reject) => {
    const tx = v3.transaction("transaction_drafts", "readwrite");
    tx.objectStore("transaction_drafts").put({
      id: "rollback-draft",
      type: "expense",
      categoryId: "legacy-unknown",
      amount: "25",
      currency: "IDR",
      status: "draft",
    });
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  v3.close();

  await assert.rejects(
    openDatabase({ name, migrationHook: () => { throw new Error("INJECTED_V3_TO_V4_FAILURE"); } }),
    /INJECTED_V3_TO_V4_FAILURE/,
  );

  const reopened = await new Promise((resolve, reject) => {
    const request = indexedDB.open(name);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    assert.equal(reopened.version, 3);
    assert.equal(reopened.objectStoreNames.contains("categories"), false);
    assert.equal((await read(reopened, "transaction_drafts", "rollback-draft")).categoryId, "legacy-unknown");
  } finally {
    reopened.close();
    await new Promise((resolve, reject) => {
      const request = indexedDB.deleteDatabase(name);
      request.onsuccess = resolve;
      request.onerror = () => reject(request.error);
    });
  }
});
