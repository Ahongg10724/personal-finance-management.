import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import { openDatabase } from "../../src/storage/database.js";
import { createCategoryRepository } from "../../src/domain/categories.js";

let sequence = 0;
async function setup() {
  const db = await openDatabase({ name: `category-test-${Date.now()}-${++sequence}` });
  let id = 0;
  const repository = createCategoryRepository(db, {
    idFactory: () => `user-category-${++id}`,
    now: () => "2026-12-14T00:00:00.000Z",
  });
  return { db, repository };
}
function op(operationId) { return { operationId }; }

test("seeds the approved deterministic system catalog", async () => {
  const { db, repository } = await setup();
  const items = await repository.list({ includeArchived: true });
  assert.equal(items.filter((item) => item.origin === "system").length, 12);
  assert.ok(items.some((item) => item.id === "sys-income-salary-v1" && item.name === "Gaji"));
  db.close();
});

test("creates user category with normalized identity", async () => {
  const { db, repository } = await setup();
  const item = await repository.create({ type: "expense", name: "  Makan   Siang " }, op("create-1"));
  assert.equal(item.name, "Makan Siang");
  assert.equal(item.normalizedName, "makan siang");
  assert.equal(item.origin, "user");
  db.close();
});

test("category name uniqueness is enforced across archived records", async () => {
  const { db, repository } = await setup();
  const first = await repository.create({ type: "expense", name: "Transport" }, op("create-2"));
  await repository.archive(first.id, op("archive-2"));
  await assert.rejects(
    repository.create({ type: "expense", name: " transport " }, op("create-3")),
  );
  const sameNameOtherType = await repository.create({ type: "income", name: "Transport" }, op("create-4"));
  assert.equal(sameNameOtherType.type, "income");
  db.close();
});

test("creates one-level same-type hierarchy and rejects invalid parent", async () => {
  const { db, repository } = await setup();
  const parent = await repository.create({ type: "expense", name: "Rumah" }, op("create-5"));
  const child = await repository.create({ type: "expense", name: "Listrik", parentCategoryId: parent.id }, op("create-6"));
  assert.equal(child.parentCategoryId, parent.id);
  await assert.rejects(
    repository.create({ type: "income", name: "Anak Salah Tipe", parentCategoryId: parent.id }, op("create-7")),
    /CATEGORY_PARENT_TYPE_MISMATCH/,
  );
  await assert.rejects(
    repository.create({ type: "expense", name: "Cucu", parentCategoryId: child.id }, op("create-8")),
    /INVALID_CATEGORY_PARENT/,
  );
  db.close();
});

test("reparents a user child only to an active same-type root", async () => {
  const { db, repository } = await setup();
  const firstParent = await repository.create({ type: "expense", name: "Transportasi Pribadi" }, op("reparent-parent-1"));
  const secondParent = await repository.create({ type: "expense", name: "Mobilitas" }, op("reparent-parent-2"));
  const child = await repository.create({ type: "expense", name: "Parkir", parentCategoryId: firstParent.id }, op("reparent-child"));
  const moved = await repository.reparent(child.id, secondParent.id, op("reparent-operation"));
  assert.equal(moved.parentCategoryId, secondParent.id);
  db.close();
});

test("system categories cannot be renamed or archived", async () => {
  const { db, repository } = await setup();
  await assert.rejects(repository.rename("sys-expense-food-v1", "Makan", op("rename-system")), /SYSTEM_CATEGORY_IMMUTABLE/);
  await assert.rejects(repository.archive("sys-expense-food-v1", op("archive-system")), /SYSTEM_CATEGORY_IMMUTABLE/);
  db.close();
});

test("rename retains versioned name history", async () => {
  const { db, repository } = await setup();
  const item = await repository.create({ type: "expense", name: "Makan" }, op("create-9"));
  const renamed = await repository.rename(item.id, "Konsumsi", op("rename-9"));
  assert.equal(renamed.categoryVersion, 2);
  const history = await new Promise((resolve, reject) => {
    const request = db.transaction("category_name_history").objectStore("category_name_history").getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  assert.equal(history.length, 2);
  assert.deepEqual(history.map((entry) => entry.categoryVersion).sort(), [1, 2]);
  assert.equal(history.find((entry) => entry.categoryVersion === 2).name, "Konsumsi");
  db.close();
});

test("parent archive cascades to active children as one archive group", async () => {
  const { db, repository } = await setup();
  const parent = await repository.create({ type: "expense", name: "Kendaraan" }, op("create-10"));
  const child = await repository.create({ type: "expense", name: "BBM", parentCategoryId: parent.id }, op("create-11"));
  const result = await repository.archive(parent.id, op("archive-10"));
  assert.deepEqual(result.affectedCategoryIds.sort(), [parent.id, child.id].sort());
  assert.equal((await repository.get(child.id)).status, "archived");
  db.close();
});

test("selective restore restores only selected child from matching archive group", async () => {
  const { db, repository } = await setup();
  const parent = await repository.create({ type: "expense", name: "Keluarga" }, op("create-12"));
  const childA = await repository.create({ type: "expense", name: "Pangan", parentCategoryId: parent.id }, op("create-13"));
  const childB = await repository.create({ type: "expense", name: "Kursus", parentCategoryId: parent.id }, op("create-14"));
  await repository.archive(parent.id, op("archive-12"));
  await repository.restore(parent.id, [childA.id], op("restore-12"));
  assert.equal((await repository.get(parent.id)).status, "active");
  assert.equal((await repository.get(childA.id)).status, "active");
  assert.equal((await repository.get(childB.id)).status, "archived");
  db.close();
});

test("archived category name remains reserved and original category can be restored", async () => {
  const { db, repository } = await setup();
  const original = await repository.create({ type: "expense", name: "Nama Dicadangkan" }, op("create-15"));
  await repository.archive(original.id, op("archive-15"));
  await assert.rejects(
    repository.create({ type: "expense", name: " nama   dicadangkan " }, op("create-16")),
  );
  await repository.restore(original.id, [], op("restore-15"));
  assert.equal((await repository.get(original.id)).status, "active");
  db.close();
});

