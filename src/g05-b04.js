const PREFIX = "pfm_g05_b04_sandbox_";
const MAX_BYTES = 16 * 1024 * 1024;
const CHUNK_BYTES = 1024 * 1024;
const MEMORY_PROBE_BYTES = 8 * 1024 * 1024;
let sandboxName = null;
let report = null;
const $ = (id) => document.getElementById(id);
const show = (value) => { $("output").textContent = JSON.stringify(value, null, 2); };
const requestResult = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error || new Error("INDEXEDDB_REQUEST_FAILED"));
});
const txDone = (tx) => new Promise((resolve, reject) => {
  tx.oncomplete = resolve;
  tx.onabort = () => reject(tx.error || new Error("INDEXEDDB_TRANSACTION_ABORTED"));
  tx.onerror = () => reject(tx.error || new Error("INDEXEDDB_TRANSACTION_FAILED"));
});
const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
async function digest(buffer) { return hex(await crypto.subtle.digest("SHA-256", buffer)); }
async function storageEstimate() {
  if (!navigator.storage?.estimate) return { supported: false, usage: null, quota: null };
  try {
    const value = await navigator.storage.estimate();
    return { supported: true, usage: value.usage ?? null, quota: value.quota ?? null };
  } catch (error) { return { supported: true, error: error.message, usage: null, quota: null }; }
}
function environment() {
  return {
    userAgent: navigator.userAgent, platform: navigator.platform || null,
    online: navigator.onLine, secureContext: isSecureContext,
    deviceMemoryHintGB: navigator.deviceMemory || null,
    performanceMemory: performance.memory ? {
      jsHeapSizeLimit: performance.memory.jsHeapSizeLimit,
      totalJSHeapSize: performance.memory.totalJSHeapSize,
      usedJSHeapSize: performance.memory.usedJSHeapSize,
    } : null,
    indexedDB: Boolean(indexedDB), storageEstimateApi: Boolean(navigator.storage?.estimate),
    timestamp: new Date().toISOString(),
  };
}
$("environment").textContent = JSON.stringify(environment(), null, 2);
async function run() {
  $("run").disabled = true; $("download").disabled = true; $("cleanup").disabled = true;
  report = null; sandboxName = PREFIX + Date.now() + "_" + crypto.randomUUID();
  let db = null;
  const started = performance.now();
  try {
    if (!indexedDB || !crypto.subtle) throw new Error("IndexedDB dan Web Crypto wajib tersedia.");
    const before = await storageEstimate();
    db = await new Promise((resolve, reject) => {
      const req = indexedDB.open(sandboxName, 1);
      req.onupgradeneeded = () => req.result.createObjectStore("probe_records", { keyPath: "id" });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error("SANDBOX_OPEN_FAILED"));
      req.onblocked = () => reject(new Error("SANDBOX_OPEN_BLOCKED"));
    });
    const payload = new Uint8Array(CHUNK_BYTES);
    for (let i = 0; i < payload.length; i++) payload[i] = (i * 31 + 17) % 256;
    const expectedHash = await digest(payload);
    let written = 0;
    for (let i = 0; i < MAX_BYTES / CHUNK_BYTES; i++) {
      const record = { id: i + 1, bytes: payload.slice().buffer, sha256: expectedHash, byteLength: CHUNK_BYTES };
      const tx = db.transaction("probe_records", "readwrite"); const done = txDone(tx);
      tx.objectStore("probe_records").put(record); await done; written += CHUNK_BYTES;
    }
    const after = await storageEstimate();
    db.close(); db = null;
    db = await new Promise((resolve, reject) => {
      const req = indexedDB.open(sandboxName);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error("SANDBOX_REOPEN_FAILED"));
      req.onblocked = () => reject(new Error("SANDBOX_REOPEN_BLOCKED"));
    });
    const readTx = db.transaction("probe_records", "readonly"); const readDone = txDone(readTx);
    const rows = await requestResult(readTx.objectStore("probe_records").getAll()); await readDone;
    let integrity = true;
    for (const row of rows) {
      if (row.byteLength !== CHUNK_BYTES || row.bytes.byteLength !== CHUNK_BYTES || await digest(row.bytes) !== row.sha256) integrity = false;
    }
    db.close(); db = null;
    let memoryProbe = { attempted: false, allocatedBytes: 0, released: true, note: "Not run." };
    try {
      const buffer = new Uint8Array(MEMORY_PROBE_BYTES);
      for (let i = 0; i < buffer.length; i += 4096) buffer[i] = 1;
      memoryProbe = { attempted: true, allocatedBytes: buffer.byteLength, released: true, note: "Bounded JS allocation; not a physical RAM measurement." };
    } catch (error) {
      memoryProbe = { attempted: true, allocatedBytes: 0, released: true, error: error.message };
    }
    const passed = rows.length === 16 && written === MAX_BYTES && integrity;
    report = {
      benchmarkId: "G05-B04", status: passed ? "PASS" : "FAIL",
      environment: environment(), storage: { before, after },
      boundedIndexedDBProbe: { databaseName: sandboxName, sandboxOnly: true, recordsWritten: written / CHUNK_BYTES, bytesWritten: written, maximumBytes: MAX_BYTES, recordsAfterReopen: rows.length, integrity, allRecordChecksumsValid: integrity },
      boundedMemoryProbe: memoryProbe,
      durationMs: Number((performance.now() - started).toFixed(2)),
      executedAt: new Date().toISOString(),
      limitations: [
        "PASS hanya mencakup bounded probe 16 MiB dan 8 MiB pada sesi/browser ini.",
        "Tidak menguji kondisi device-wide low storage atau low memory dan tidak menetapkan kapasitas maksimum.",
        "Storage quota adalah estimasi browser; deviceMemory dan performance.memory adalah hint/diagnostik, bukan pengukuran fisik RAM.",
        "Tidak ada usaha memenuhi storage atau memicu out-of-memory secara sengaja."
      ]
    };
    $("status").textContent = report.status + " — bounded probe selesai.";
    $("cleanup").disabled = false; $("download").disabled = false; show(report);
  } catch (error) {
    if (db) db.close();
    report = { benchmarkId: "G05-B04", status: "BLOCKED", environment: environment(), sandboxDatabaseName: sandboxName, error: { name: error.name, message: error.message }, executedAt: new Date().toISOString(), limitations: ["Tidak ada klaim PASS; periksa error dan kondisi browser sebelum mengulang."] };
    $("status").textContent = "BLOCKED — probe tidak dapat diselesaikan.";
    $("cleanup").disabled = false; $("download").disabled = false; show(report);
  } finally { $("run").disabled = false; }
}
$("run").addEventListener("click", run);
$("download").addEventListener("click", () => {
  if (!report) return;
  const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }));
  const a = document.createElement("a"); a.href = url; a.download = "G05-B04-resource-probe-report.json"; a.click(); URL.revokeObjectURL(url);
});
$("cleanup").addEventListener("click", async () => {
  if (!sandboxName || !sandboxName.startsWith(PREFIX)) return;
  if (!confirm("Hapus hanya database sandbox G05-B04 ini?")) return;
  const name = sandboxName;
  const req = indexedDB.deleteDatabase(name);
  try {
    await requestResult(req); $("status").textContent = "Sandbox G05-B04 dihapus. Database PFM utama tidak disentuh.";
    $("cleanup").disabled = true; sandboxName = null;
  } catch (error) { $("status").textContent = "Cleanup gagal: " + error.message; }
});
