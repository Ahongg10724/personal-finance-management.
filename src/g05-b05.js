import { openDatabase, applySchemaUpgrade } from "./storage/database.js";

const PREFIX = "pfm_g05_b05_sandbox_";
const createdNames = new Set();
let latestReport = null;
const $ = (id) => document.getElementById(id);
const show = (value) => { $("output").textContent = JSON.stringify(value, null, 2); };
const setStatus = (value) => { $("status").textContent = value; };
const makeName = (label) => {
  const name = PREFIX + label + "_" + Date.now() + "_" + crypto.randomUUID();
  createdNames.add(name);
  return name;
};
const requestResult = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error || new Error("INDEXEDDB_REQUEST_FAILED"));
});
const txDone = (tx) => new Promise((resolve, reject) => {
  tx.oncomplete = resolve;
  tx.onabort = () => reject(tx.error || new Error("INDEXEDDB_TRANSACTION_ABORTED"));
  tx.onerror = () => reject(tx.error || new Error("INDEXEDDB_TRANSACTION_FAILED"));
});
const environment = () => ({
  userAgent: navigator.userAgent,
  platform: navigator.platform || null,
  online: navigator.onLine,
  secureContext: isSecureContext,
  indexedDB: Boolean(indexedDB),
  timestamp: new Date().toISOString(),
});
const assert = (condition, message) => {
  if (!condition) throw new Error("ASSERTION_FAILED: " + message);
};
async function createV3Fixture(name) {
  const db = await openDatabase({ name, version: 3 });
  const tx = db.transaction("transaction_drafts", "readwrite");
  const done = txDone(tx);
  tx.objectStore("transaction_drafts").put({
    id: "b05-source-record-001", type: "expense", amount: "12500",
    currency: "IDR", status: "draft", categoryId: "legacy-category-01",
    note: "G05-B05 synthetic fixture",
  });
  await done;
  db.close();
}
async function inspectDatabase(name) {
  // Open without an explicit version: inspection must never trigger an upgrade.
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open(name);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("INSPECTION_OPEN_FAILED"));
    request.onblocked = () => reject(new Error("INSPECTION_OPEN_BLOCKED"));
  });
  const version = db.version;
  let rows = [];
  if (db.objectStoreNames.contains("transaction_drafts")) {
    const tx = db.transaction("transaction_drafts", "readonly");
    const done = txDone(tx);
    rows = await requestResult(tx.objectStore("transaction_drafts").getAll());
    await done;
  }
  db.close();
  return { version, rows };
}
async function blockedUpgradeScenario() {
  const name = makeName("blocked");
  await createV3Fixture(name);
  const blocker = await requestResult(indexedDB.open(name));
  assert(blocker.version === 3, "blocking connection must be schema v3");
  const result = await new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 4);
    let blockedObserved = false;
    request.onblocked = () => {
      blockedObserved = true;
      blocker.close();
    };
    request.onupgradeneeded = (event) => {
      applySchemaUpgrade(request.result, request.transaction, event.oldVersion, event.newVersion);
    };
    request.onsuccess = () => {
      const db = request.result;
      const version = db.version;
      db.close();
      resolve({ blockedObserved, upgradeCompleted: true, resultingVersion: version });
    };
    request.onerror = () => {
      blocker.close();
      reject(request.error || new Error("BLOCKED_UPGRADE_FAILED"));
    };
  });
  assert(result.blockedObserved, "blocked event must be observed");
  assert(result.resultingVersion === 4, "upgrade must complete at v4 after blocker closes");
  const reopened = await inspectDatabase(name);
  assert(reopened.version === 4, "v4 database must reopen");
  assert(reopened.rows.length === 1 && reopened.rows[0].id === "b05-source-record-001", "source draft must persist");
  return { databaseName: name, ...result, reopenedVersion: reopened.version, sourceDraftPreserved: true };
}
async function migrationFailureScenario() {
  const name = makeName("migration_abort");
  await createV3Fixture(name);
  let rejected = false;
  let rejectionMessage = null;
  try {
    await openDatabase({
      name,
      migrationHook: ({ tx, oldVersion, newVersion }) => {
        if (oldVersion === 3 && newVersion === 4) tx.abort();
      },
    });
  } catch (error) {
    rejected = true;
    rejectionMessage = error.message;
  }
  assert(rejected, "injected migration abort must reject openDatabase");
  const reopened = await inspectDatabase(name);
  assert(reopened.version === 3, "aborted upgrade must leave database at v3");
  assert(reopened.rows.length === 1 && reopened.rows[0].id === "b05-source-record-001", "source draft must remain intact");
  return { databaseName: name, upgradeRejected: rejected, rejectionMessage, resultingVersion: reopened.version, sourceDraftPreserved: true };
}
async function transactionAbortScenario() {
  const name = makeName("transaction_abort");
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("store_a", { keyPath: "id" });
      request.result.createObjectStore("store_b", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("ABORT_FIXTURE_OPEN_FAILED"));
  });
  const tx = db.transaction(["store_a", "store_b"], "readwrite");
  const done = txDone(tx);
  tx.objectStore("store_a").put({ id: "synthetic-a", value: 1 });
  tx.objectStore("store_b").put({ id: "synthetic-b", value: 2 });
  tx.abort();
  let abortObserved = false;
  try { await done; } catch { abortObserved = true; }
  db.close();
  assert(abortObserved, "transaction abort must be observed");
  const reopened = await requestResult(indexedDB.open(name));
  const readTx = reopened.transaction(["store_a", "store_b"], "readonly");
  const readDone = txDone(readTx);
  const [a, b] = await Promise.all([
    requestResult(readTx.objectStore("store_a").getAll()),
    requestResult(readTx.objectStore("store_b").getAll()),
  ]);
  await readDone;
  reopened.close();
  assert(a.length === 0 && b.length === 0, "both stores must remain unchanged after abort");
  return { databaseName: name, abortObserved, storeARecordsAfterAbort: a.length, storeBRecordsAfterAbort: b.length, atomicRollbackVerified: true };
}
async function run() {
  $("run").disabled = true;
  $("download").disabled = true;
  $("cleanup").disabled = true;
  latestReport = null;
  const scenarios = {};
  const errors = [];
  try {
    if (!indexedDB || !crypto?.randomUUID) throw new Error("IndexedDB and crypto.randomUUID are required.");
    setStatus("B05-01 — blocked upgrade...");
    try { scenarios.blockedUpgrade = { status: "PASS", ...(await blockedUpgradeScenario()) }; }
    catch (error) { scenarios.blockedUpgrade = { status: "FAIL", error: { name: error.name, message: error.message } }; errors.push("blockedUpgrade"); }
    setStatus("B05-02 — migration failure...");
    try { scenarios.migrationFailure = { status: "PASS", ...(await migrationFailureScenario()) }; }
    catch (error) { scenarios.migrationFailure = { status: "FAIL", error: { name: error.name, message: error.message } }; errors.push("migrationFailure"); }
    setStatus("B05-03 — transaction abort...");
    try { scenarios.transactionAbort = { status: "PASS", ...(await transactionAbortScenario()) }; }
    catch (error) { scenarios.transactionAbort = { status: "FAIL", error: { name: error.name, message: error.message } }; errors.push("transactionAbort"); }
    const allPassed = errors.length === 0;
    latestReport = {
      benchmarkId: "G05-B05",
      status: allPassed ? "PASS" : "FAIL",
      environment: environment(),
      scenarios,
      databaseNames: [...createdNames],
      checks: {
        blockedEventObserved: scenarios.blockedUpgrade?.status === "PASS" && scenarios.blockedUpgrade.blockedObserved,
        upgradeRecoveredAfterBlockerClosed: scenarios.blockedUpgrade?.status === "PASS" && scenarios.blockedUpgrade.upgradeCompleted,
        migrationAbortPreservedV3: scenarios.migrationFailure?.status === "PASS" && scenarios.migrationFailure.resultingVersion === 3,
        sourceDraftPreserved: scenarios.migrationFailure?.status === "PASS" && scenarios.migrationFailure.sourceDraftPreserved,
        multiStoreAbortAtomic: scenarios.transactionAbort?.status === "PASS" && scenarios.transactionAbort.atomicRollbackVerified,
      },
      errors,
      executedAt: new Date().toISOString(),
      limitations: [
        "Blocked upgrade uses two IndexedDB connections in one page; it is not a multi-device test.",
        "Migration failure is injected through the application's migrationHook in a sandbox database.",
        "Transaction abort validates browser IndexedDB atomic rollback for a synthetic two-store transaction.",
        "Does not prove power-loss durability, all browser/device failure modes, production recovery, or synchronization.",
        "All findings apply only to this browser session and the executed synthetic scenarios.",
      ],
    };
    setStatus(allPassed ? "PASS — seluruh skenario B05 selesai." : "FAIL — satu atau lebih skenario tidak memenuhi kriteria.");
    show(latestReport);
    $("download").disabled = false;
    $("cleanup").disabled = createdNames.size === 0;
  } catch (error) {
    latestReport = {
      benchmarkId: "G05-B05", status: "BLOCKED", environment: environment(),
      databaseNames: [...createdNames],
      error: { name: error.name, message: error.message },
      executedAt: new Date().toISOString(),
      limitations: ["Tidak ada klaim PASS; periksa error sebelum mengulang."],
    };
    setStatus("BLOCKED — benchmark tidak dapat diselesaikan.");
    show(latestReport);
    $("download").disabled = false;
    $("cleanup").disabled = createdNames.size === 0;
  } finally {
    $("run").disabled = false;
  }
}
$("environment").textContent = JSON.stringify(environment(), null, 2);
$("run").addEventListener("click", run);
$("download").addEventListener("click", () => {
  if (!latestReport) return;
  const url = URL.createObjectURL(new Blob([JSON.stringify(latestReport, null, 2)], { type: "application/json" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "G05-B05-failure-recovery-report.json";
  anchor.click();
  URL.revokeObjectURL(url);
});
$("cleanup").addEventListener("click", async () => {
  const names = [...createdNames].filter((name) => name.startsWith(PREFIX));
  if (!names.length || !confirm("Hapus hanya database sandbox G05-B05 yang dibuat oleh sesi ini?")) return;
  const outcomes = [];
  for (const name of names) {
    const outcome = await new Promise((resolve) => {
      const request = indexedDB.deleteDatabase(name);
      request.onsuccess = () => resolve({ name, deleted: true });
      request.onerror = () => resolve({ name, deleted: false, error: request.error?.message || "DELETE_FAILED" });
      request.onblocked = () => resolve({ name, deleted: false, error: "DELETE_BLOCKED" });
    });
    outcomes.push(outcome);
    if (outcome.deleted) createdNames.delete(name);
  }
  setStatus("Cleanup selesai untuk nama sandbox sesi ini. Database PFM utama tidak disentuh.");
  $("cleanup").disabled = createdNames.size === 0;
  if (latestReport) latestReport.cleanup = outcomes;
  show(latestReport);
});
