import { openDatabase } from "./storage/database.js";

const PREFIXES = Object.freeze({
  "G05-B01": "pfm_g05_b01_sandbox_",
  "G05-B02": "pfm_g05_b02_sandbox_",
  "G05-B03": "pfm_g05_b03_sandbox_",
});
const FIXTURES = Object.freeze({
  "G05-B01": { total: 100, valid: 80, unknown: 15, mismatch: 5, quarantined: 20, income: 40, expense: 40 },
  "G05-B02": { total: 1000, valid: 800, unknown: 150, mismatch: 50, quarantined: 200, income: 400, expense: 400 },
  "G05-B03": { total: 5000, valid: 4000, unknown: 750, mismatch: 250, quarantined: 1000, income: 2000, expense: 2000 },
});
let activeDatabaseName = null;
let latestReport = null;

const $ = (id) => document.getElementById(id);
const setStatus = (message) => { $("status").textContent = message; };
const show = (value) => { $("output").textContent = typeof value === "string" ? value : JSON.stringify(value, null, 2); };

function environment() {
  const values = [
    ["User agent", navigator.userAgent],
    ["Platform", navigator.platform || "Not reported"],
    ["Online", String(navigator.onLine)],
    ["IndexedDB", String(Boolean(globalThis.indexedDB))],
    ["Secure context", String(globalThis.isSecureContext)],
    ["Device memory hint", navigator.deviceMemory ? `${navigator.deviceMemory} GB` : "Not exposed by browser"],
    ["Timestamp", new Date().toISOString()],
  ];
  $("environment").replaceChildren(...values.map(([label, value]) => {
    const item = document.createElement("div");
    const strong = document.createElement("strong");
    strong.textContent = label;
    const detail = document.createElement("div");
    detail.textContent = value;
    item.append(strong, detail);
    return item;
  }));
}

function makeSandboxName(benchmarkId) {
  const prefix = PREFIXES[benchmarkId];
  return `${prefix}${Date.now()}_${crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2)}`;
}

function fixtureRows(benchmarkId) {
  const spec = FIXTURES[benchmarkId];
  const rows = [];
  const add = (id, type, categoryId, index) => rows.push({
    id,
    type,
    categoryId,
    amount: String(1000 + index) + (index % 2 ? ".50" : ""),
    currency: "IDR",
    status: "draft",
    createdAt: new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString(),
    note: `${benchmarkId}-SYNTHETIC-${String(index + 1).padStart(4, "0")}`,
  });

  for (let i = 0; i < spec.income; i += 1) {
    add(`${benchmarkId.toLowerCase()}-income-${String(i + 1).padStart(4, "0")}`, "income", "sys-income-salary-v1", i);
  }
  for (let i = 0; i < spec.expense; i += 1) {
    add(`${benchmarkId.toLowerCase()}-expense-${String(i + 1).padStart(4, "0")}`, "expense", "sys-expense-food-v1", spec.income + i);
  }
  for (let i = 0; i < spec.unknown; i += 1) {
    const index = spec.income + spec.expense + i;
    add(`${benchmarkId.toLowerCase()}-unknown-${String(i + 1).padStart(4, "0")}`, "expense", `legacy-category-${i + 1}`, index);
  }
  for (let i = 0; i < spec.mismatch; i += 1) {
    const index = spec.income + spec.expense + spec.unknown + i;
    add(`${benchmarkId.toLowerCase()}-mismatch-${String(i + 1).padStart(4, "0")}`, "expense", "sys-income-salary-v1", index);
  }
  return rows;
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("INDEXEDDB_REQUEST_FAILED"));
  });
}

function transactionDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error || new Error("INDEXEDDB_TRANSACTION_ABORTED"));
    tx.onerror = () => reject(tx.error || new Error("INDEXEDDB_TRANSACTION_FAILED"));
  });
}

async function checksum(rows) {
  const canonical = rows
    .map(({ id, type, categoryId, amount, currency, status, createdAt, note }) =>
      ({ id, type, categoryId, amount, currency, status, createdAt, note }))
    .sort((a, b) => a.id.localeCompare(b.id));
  const bytes = new TextEncoder().encode(JSON.stringify(canonical));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function readAll(db, storeName) {
  const tx = db.transaction(storeName, "readonly");
  const done = transactionDone(tx);
  const rows = await requestResult(tx.objectStore(storeName).getAll());
  await done;
  return rows;
}

async function createV3Fixture(name, rows) {
  const db = await openDatabase({ name, version: 3 });
  const tx = db.transaction("transaction_drafts", "readwrite");
  const done = transactionDone(tx);
  const store = tx.objectStore("transaction_drafts");
  for (const row of rows) store.add(row);
  await done;
  db.close();
}

function assert(condition, message) {
  if (!condition) throw new Error(`BENCHMARK_ASSERTION_FAILED: ${message}`);
}

async function runBenchmark(benchmarkId) {
  const expected = FIXTURES[benchmarkId];
  if (!expected) throw new Error("UNKNOWN_BENCHMARK_ID");
  if (!globalThis.indexedDB || !globalThis.crypto?.subtle) {
    throw new Error("Browser membutuhkan IndexedDB dan Web Crypto pada secure context.");
  }

  const name = makeSandboxName(benchmarkId);
  activeDatabaseName = name;
  $("cleanup").disabled = true;
  latestReport = null;
  $("download").disabled = true;

  const sourceRows = fixtureRows(benchmarkId);
  assert(sourceRows.length === expected.total, "fixture count tidak sesuai spesifikasi");
  const sourceChecksum = await checksum(sourceRows);

  setStatus(`Membuat database sandbox schema v3 untuk ${benchmarkId}...`);
  await createV3Fixture(name, sourceRows);

  setStatus(`Menjalankan migrasi schema v3 ke v4 untuk ${expected.total.toLocaleString("id-ID")} draft...`);
  const startedAt = performance.now();
  const migrated = await openDatabase({ name });
  const migrationDurationMs = Number((performance.now() - startedAt).toFixed(2));

  try {
    const migratedRows = await readAll(migrated, "transaction_drafts");
    const categories = await readAll(migrated, "categories");
    const quarantine = await readAll(migrated, "quarantine");
    const journal = await readAll(migrated, "migration_journal");

    const migratedChecksum = await checksum(migratedRows);
    const resolved = migratedRows.filter((row) => row.categoryResolution === "resolved");
    const unresolved = migratedRows.filter((row) => row.categoryResolution === "unresolved");
    const systemCategories = categories.filter((category) => category.origin === "system");
    const idSet = new Set(migratedRows.map((row) => row.id));
    const quarantineDraftIds = new Set(quarantine.map((row) => row.sourceDraftId));

    assert(migrated.version === 4, "database version harus 4");
    assert(migratedRows.length === expected.total, `jumlah draft harus tetap ${expected.total}`);
    assert(idSet.size === expected.total, "semua ID draft harus unik");
    assert(migratedChecksum === sourceChecksum, "checksum field sumber harus sama sebelum/sesudah migrasi");
    assert(resolved.length === expected.valid, `referensi valid harus resolved sebanyak ${expected.valid}`);
    assert(unresolved.length === expected.quarantined, `referensi bermasalah harus unresolved sebanyak ${expected.quarantined}`);
    assert(quarantine.length === expected.quarantined, `harus ada ${expected.quarantined} record karantina`);
    assert(systemCategories.length === 12, "harus ada tepat 12 kategori sistem");
    assert(journal.some((entry) => entry.id === "schema-3-to-4"), "migration journal v3-v4 harus tercatat");

    for (const row of migratedRows) {
      assert(row.legacyOriginalCategoryId === row.categoryId, `original category ID berubah pada ${row.id}`);
      if (row.categoryResolution === "unresolved") {
        assert(quarantineDraftIds.has(row.id), `karantina tidak ditemukan untuk ${row.id}`);
      }
    }

    migrated.close();
    const reopened = await openDatabase({ name });
    const reopenedRows = await readAll(reopened, "transaction_drafts");
    const reopenedQuarantine = await readAll(reopened, "quarantine");
    assert(reopened.version === 4, "database harus tetap v4 setelah dibuka ulang");
    assert(reopenedRows.length === expected.total, `${expected.total} draft harus tetap ada setelah buka ulang`);
    assert(reopenedQuarantine.length === expected.quarantined, `karantina harus tetap ${expected.quarantined} setelah buka ulang`);
    reopened.close();

    latestReport = {
      benchmarkId,
      status: "PASS",
      dataset: { ...expected },
      database: { name, sourceVersion: 3, targetVersion: 4, sandboxOnly: true },
      migrationDurationMs,
      checks: {
        sourceChecksum,
        migratedChecksum,
        checksumPreserved: true,
        draftIdsPreserved: true,
        validReferencesResolved: resolved.length,
        unresolvedReferencesQuarantined: unresolved.length,
        quarantineRecords: quarantine.length,
        systemCategories: systemCategories.length,
        migrationJournalRecorded: true,
        closeReopenPersistence: true,
      },
      browser: {
        userAgent: navigator.userAgent,
        platform: navigator.platform || null,
        online: navigator.onLine,
        secureContext: isSecureContext,
        deviceMemoryHintGB: navigator.deviceMemory || null,
      },
      executedAt: new Date().toISOString(),
      limitations: [
        `Benchmark ini mengukur satu migrasi sintetis ${expected.total} draft pada browser saat ini.`,
        "Hasil tidak menetapkan kapasitas maksimum dan tidak menggantikan skenario low-storage/low-memory.",
        "Waktu migrasi mencakup openDatabase upgrade dan tidak mencakup pembuatan fixture.",
        "RAM perangkat penuh tidak selalu diekspos browser; deviceMemory hanya hint bila tersedia.",
      ],
    };
    setStatus(`PASS — ${benchmarkId}: migrasi ${expected.total.toLocaleString("id-ID")} draft selesai dalam ${migrationDurationMs} ms.`);
    show(latestReport);
    $("download").disabled = false;
    $("cleanup").disabled = false;
    return latestReport;
  } catch (error) {
    migrated.close();
    latestReport = {
      benchmarkId,
      status: "FAIL",
      dataset: { ...expected },
      database: { name, sourceVersion: 3, targetVersion: 4, sandboxOnly: true },
      migrationDurationMs,
      error: { name: error.name, message: error.message },
      browser: { userAgent: navigator.userAgent, platform: navigator.platform || null },
      executedAt: new Date().toISOString(),
    };
    setStatus(`FAIL — ${benchmarkId}: pemeriksaan benchmark tidak terpenuhi.`);
    show(latestReport);
    $("download").disabled = false;
    $("cleanup").disabled = false;
    return latestReport;
  }
}

for (const benchmarkId of Object.keys(FIXTURES)) {
  $(benchmarkId.toLowerCase()).addEventListener("click", async () => {
    for (const id of Object.keys(FIXTURES)) $(id.toLowerCase()).disabled = true;
    try {
      await runBenchmark(benchmarkId);
    } catch (error) {
      latestReport = {
        benchmarkId,
        status: "BLOCKED",
        error: { name: error.name, message: error.message },
        executedAt: new Date().toISOString(),
        browser: { userAgent: navigator.userAgent },
      };
      setStatus(`BLOCKED — ${benchmarkId}: benchmark tidak dapat diselesaikan.`);
      show(latestReport);
      $("download").disabled = false;
      $("cleanup").disabled = !activeDatabaseName;
    } finally {
      for (const id of Object.keys(FIXTURES)) $(id.toLowerCase()).disabled = false;
    }
  });
}

$("download").addEventListener("click", () => {
  if (!latestReport) return;
  const blob = new Blob([JSON.stringify(latestReport, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${latestReport.benchmarkId}-${latestReport.status}-report.json`;
  anchor.click();
  URL.revokeObjectURL(url);
});

$("cleanup").addEventListener("click", async () => {
  if (!activeDatabaseName) return;
  const allowedPrefix = Object.values(PREFIXES).find((prefix) => activeDatabaseName.startsWith(prefix));
  if (!allowedPrefix) return;
  const name = activeDatabaseName;
  if (!confirm(`Hapus hanya database sandbox ${name}?`)) return;
  const request = indexedDB.deleteDatabase(name);
  try {
    await requestResult(request);
    setStatus("Database sandbox benchmark dihapus. Database PFM utama tidak disentuh.");
    $("cleanup").disabled = true;
    activeDatabaseName = null;
  } catch (error) {
    setStatus(`Gagal menghapus sandbox: ${error.message}`);
  }
});

environment();
