import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import {
  DATABASE_NAME,
  DATABASE_VERSION,
  openDatabase,
  getOutboxCommand,
  listOutboxCommands,
  saveOutboxCommand,
} from "../../src/storage/database.js";

function uniqueName() {
  return `pfm-test-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function deleteDatabase(name) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("DELETE_BLOCKED"));
  });
}

function openV1(name) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore("metadata", { keyPath: "key" });
      db.createObjectStore("migration_journal", { keyPath: "id" });
      const outbox = db.createObjectStore("command_outbox", { keyPath: "commandId" });
      outbox.createIndex("by_status", "status");
      outbox.createIndex("by_created_at", "createdAt");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

test("fresh database opens at current version and has all stores", async () => {
  const name = uniqueName();
  const db = await openDatabase({ name });
  assert.equal(db.version, DATABASE_VERSION);
  for (const store of ["metadata", "migration_journal", "command_outbox", "quarantine", "categories", "category_name_history", "operation_registry", "transaction_audit_events"]) {
    assert.equal(db.objectStoreNames.contains(store), true);
  }
  db.close();
  await deleteDatabase(name);
});

test("populated v1 database migrates to v4 without losing user data", async () => {
  const name = uniqueName();
  const v1 = await openV1(name);
  await new Promise((resolve, reject) => {
    const tx = v1.transaction(["metadata", "command_outbox"], "readwrite");
    tx.objectStore("metadata").put({ key: "profile", value: "preserve-me" });
    tx.objectStore("command_outbox").put({
      commandId: "cmd-existing",
      payloadFingerprint: "sha256:abc",
      status: "SYNC_PENDING",
      createdAt: "2026-12-13T00:00:00.000Z",
    });
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  v1.close();

  const v2 = await openDatabase({ name });
  assert.equal(v2.version, 4);
  const metadata = await new Promise((resolve, reject) => {
    const request = v2.transaction("metadata").objectStore("metadata").get("profile");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  assert.equal(metadata.value, "preserve-me");
  assert.equal((await getOutboxCommand(v2, "cmd-existing")).status, "SYNC_PENDING");
  assert.equal(v2.objectStoreNames.contains("quarantine"), true);
  assert.equal(v2.objectStoreNames.contains("accounts"), true);
  assert.equal(v2.objectStoreNames.contains("transaction_drafts"), true);\n  for (const store of ["categories", "category_name_history", "operation_registry", "transaction_audit_events"]) {\n    assert.equal(v2.objectStoreNames.contains(store), true);\n  }
  v2.close();
  await deleteDatabase(name);
});

test("failed v1-to-v2 migration rolls back and preserves v1 data", async () => {
  const name = uniqueName();
  const v1 = await openV1(name);
  await new Promise((resolve, reject) => {
    const tx = v1.transaction("metadata", "readwrite");
    tx.objectStore("metadata").put({ key: "recovery", value: "intact" });
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  v1.close();

  await assert.rejects(
    openDatabase({ name, migrationHook: () => { throw new Error("INJECTED_MIGRATION_FAILURE"); } }),
    /INJECTED_MIGRATION_FAILURE/,
  );

  const reopened = await new Promise((resolve, reject) => {
    const request = indexedDB.open(name);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  assert.equal(reopened.version, 1);
  assert.equal(reopened.objectStoreNames.contains("quarantine"), false);
  const preserved = await new Promise((resolve, reject) => {
    const request = reopened.transaction("metadata").objectStore("metadata").get("recovery");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  assert.equal(preserved.value, "intact");
  reopened.close();
  await deleteDatabase(name);
});

test("outbox returns original command for exact retry and rejects altered payload", async () => {
  const name = uniqueName();
  const db = await openDatabase({ name });
  const command = {
    commandId: "cmd-1",
    payloadFingerprint: "sha256:one",
    status: "LOCAL_SAVED",
    createdAt: "2026-12-13T00:00:00.000Z",
  };
  await saveOutboxCommand(db, command);
  const retry = await saveOutboxCommand(db, { ...command, status: "SYNC_PENDING" });
  assert.equal(retry.payloadFingerprint, command.payloadFingerprint);
  assert.equal((await listOutboxCommands(db)).length, 1);
  await assert.rejects(
    saveOutboxCommand(db, { ...command, payloadFingerprint: "sha256:changed" }),
    /IDEMPOTENCY_KEY_REUSE/,
  );
  assert.equal((await getOutboxCommand(db, "cmd-1")).payloadFingerprint, "sha256:one");
  db.close();
  await deleteDatabase(name);
});

test("populated v2 database migrates to v4 preserving P1 records", async () => {
  const name = uniqueName();
  const v2 = await new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore("metadata", { keyPath: "key" });
      db.createObjectStore("migration_journal", { keyPath: "id" });
      const outbox = db.createObjectStore("command_outbox", { keyPath: "commandId" });
      outbox.createIndex("by_status", "status");
      outbox.createIndex("by_created_at", "createdAt");
      db.createObjectStore("quarantine", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  await new Promise((resolve, reject) => {
    const tx = v2.transaction(["metadata", "command_outbox", "quarantine"], "readwrite");
    tx.objectStore("metadata").put({ key: "p2-migration", value: "keep" });
    tx.objectStore("command_outbox").put({ commandId: "p1-cmd", payloadFingerprint: "fp", status: "LOCAL_SAVED", createdAt: "2026-12-13T00:00:00.000Z" });
    tx.objectStore("quarantine").put({ id: "q1", reason: "preserve" });
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  v2.close();
  const v3 = await openDatabase({ name });
  assert.equal(v3.version, 4);
  assert.equal(v3.objectStoreNames.contains("accounts"), true);
  assert.equal(v3.objectStoreNames.contains("transaction_drafts"), true);\n  for (const store of ["categories", "category_name_history", "operation_registry", "transaction_audit_events"]) {\n    assert.equal(v3.objectStoreNames.contains(store), true);\n  }
  const tx = v3.transaction(["metadata", "command_outbox", "quarantine"], "readonly");
  const values = await Promise.all(["metadata", "command_outbox", "quarantine"].map((store, i) => new Promise((resolve, reject) => {
    const key = ["p2-migration", "p1-cmd", "q1"][i];
    const request = tx.objectStore(store).get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  })));
  assert.equal(values[0].value, "keep");
  assert.equal(values[1].payloadFingerprint, "fp");
  assert.equal(values[2].reason, "preserve");
  v3.close();
  await deleteDatabase(name);
});


test("failed v2-to-v3 migration rolls back and preserves all v2 data", async () => {
  const name = uniqueName();
  const v2 = await new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore("metadata", { keyPath: "key" });
      db.createObjectStore("migration_journal", { keyPath: "id" });
      const outbox = db.createObjectStore("command_outbox", { keyPath: "commandId" });
      outbox.createIndex("by_status", "status");
      outbox.createIndex("by_created_at", "createdAt");
      db.createObjectStore("quarantine", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  await new Promise((resolve, reject) => {
    const tx = v2.transaction(["metadata", "command_outbox", "quarantine"], "readwrite");
    tx.objectStore("metadata").put({ key: "rollback-check", value: "metadata-intact" });
    tx.objectStore("command_outbox").put({
      commandId: "rollback-command",
      payloadFingerprint: "sha256:rollback",
      status: "LOCAL_SAVED",
      createdAt: "2026-12-13T00:00:00.000Z",
    });
    tx.objectStore("quarantine").put({ id: "rollback-quarantine", reason: "preserve-me" });
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  v2.close();

  await assert.rejects(
    openDatabase({ name, migrationHook: () => { throw new Error("INJECTED_V2_TO_V3_FAILURE"); } }),
    /INJECTED_V2_TO_V3_FAILURE/,
  );

  const reopened = await new Promise((resolve, reject) => {
    const request = indexedDB.open(name);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    assert.equal(reopened.version, 2);
    assert.equal(reopened.objectStoreNames.contains("accounts"), false);
    assert.equal(reopened.objectStoreNames.contains("transaction_drafts"), false);
    const tx = reopened.transaction(["metadata", "command_outbox", "quarantine"], "readonly");
    const read = (store, key) => new Promise((resolve, reject) => {
      const request = tx.objectStore(store).get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const [metadata, command, quarantine] = await Promise.all([
      read("metadata", "rollback-check"),
      read("command_outbox", "rollback-command"),
      read("quarantine", "rollback-quarantine"),
    ]);
    assert.equal(metadata.value, "metadata-intact");
    assert.equal(command.payloadFingerprint, "sha256:rollback");
    assert.equal(quarantine.reason, "preserve-me");
  } finally {
    reopened.close();
    await deleteDatabase(name);
  }
});
