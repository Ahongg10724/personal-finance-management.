import { useEffect, useMemo, useState } from "react";
import { openDatabase } from "../storage/database.js";
import { createAccountRepository } from "../domain/accounts.js";
import { createAccountUseCases } from "../application/accounts.js";

const ACCOUNT_TYPES = [
  { value: "cash", label: "Tunai" },
  { value: "bank", label: "Bank" },
  { value: "e_wallet", label: "Dompet digital" },
  { value: "other", label: "Lainnya" },
];

const CURRENCIES = ["IDR", "USD", "EUR", "SGD", "MYR", "AUD", "JPY", "CNY", "GBP"];

function formatCurrency(amount, currency) {
  try {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount}`;
  }
}

export function App() {
  const [useCases, setUseCases] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [name, setName] = useState("");
  const [type, setType] = useState("cash");
  const [currency, setCurrency] = useState("IDR");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    let db;
    async function initialize() {
      try {
        db = await openDatabase();
        if (!active) { db.close(); return; }
        const service = createAccountUseCases(createAccountRepository(db));
        const rows = await service.listActiveAccounts();
        if (active) {
          setUseCases(service);
          setAccounts(rows);
        }
      } catch (cause) {
        if (active) setError(cause?.message || "DATABASE_OPEN_FAILED");
      } finally {
        if (active) setLoading(false);
      }
    }
    initialize();
    return () => {
      active = false;
      db?.close();
    };
  }, []);

  const accountCount = useMemo(() => accounts.length, [accounts]);

  async function submit(event) {
    event.preventDefault();
    if (!useCases || saving) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await useCases.createAccount({ name, type, currency });
      setAccounts(await useCases.listActiveAccounts());
      setName("");
      setNotice("Akun tersimpan di perangkat ini.");
    } catch (cause) {
      setError(cause?.message || "ACCOUNT_CREATE_FAILED");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="PFM beranda">
          <span className="brand-mark">P</span>
          <span><strong>PFM</strong><small>Personal Finance Management</small></span>
        </a>
        <span className="local-indicator"><i /> Local-first</span>
      </header>

      <main className="workspace">
        <section className="intro">
          <p className="eyebrow">RUANG KERJA KEUANGAN</p>
          <h1>Kelola keuangan dengan lebih teratur.</h1>
          <p className="intro-copy">Fondasi pencatatan keuangan pribadi yang mengutamakan integritas data dan pemulihan.</p>
        </section>

        <section className="status-strip" aria-label="Status aplikasi">
          <div><span className="status-dot" /> <strong>Data lokal</strong><small>Disimpan pada browser ini</small></div>
          <div><strong>{accountCount}</strong><small>Akun aktif</small></div>
          <div><strong>Fondasi P2</strong><small>Account & draft workspace</small></div>
        </section>

        <div className="content-grid">
          <section className="panel account-panel">
            <div className="panel-heading">
              <div><p className="eyebrow">DATA MASTER</p><h2>Akun keuangan</h2></div>
              <span className="count-pill">{accountCount}</span>
            </div>
            <p className="muted">Daftarkan rekening bank, uang tunai, atau dompet digital yang digunakan.</p>

            {loading ? <p className="empty-state">Memuat database lokal…</p> : (
              <div className="account-list">
                {accounts.length === 0 ? (
                  <div className="empty-state">
                    <span className="empty-icon">＋</span>
                    <strong>Belum ada akun</strong>
                    <span>Tambahkan akun pertama melalui formulir.</span>
                  </div>
                ) : accounts.map((account) => (
                  <article className="account-row" key={account.id}>
                    <span className="account-symbol">{account.type === "bank" ? "▤" : account.type === "e_wallet" ? "▣" : "◉"}</span>
                    <span className="account-details"><strong>{account.name}</strong><small>{ACCOUNT_TYPES.find((item) => item.value === account.type)?.label || account.type}</small></span>
                    <span className="currency-tag">{account.currency}</span>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="panel form-panel">
            <p className="eyebrow">TAMBAH DATA</p>
            <h2>Buat akun baru</h2>
            <form onSubmit={submit}>
              <label htmlFor="account-name">Nama akun</label>
              <input id="account-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} placeholder="Contoh: Rekening utama" required />
              <label htmlFor="account-type">Jenis akun</label>
              <select id="account-type" value={type} onChange={(event) => setType(event.target.value)}>
                {ACCOUNT_TYPES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
              <label htmlFor="account-currency">Mata uang</label>
              <select id="account-currency" value={currency} onChange={(event) => setCurrency(event.target.value)}>
                {CURRENCIES.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
              {error && <p className="message error" role="alert">{error}</p>}
              {notice && <p className="message success" role="status">{notice}</p>}
              <button type="submit" disabled={loading || saving || !useCases}>{saving ? "Menyimpan…" : "Simpan akun"}</button>
            </form>
          </section>
        </div>

        <section className="scope-note">
          <strong>Rilis fondasi aplikasi</strong>
          <p>Versi ini menyediakan workspace akun lokal. Ledger, saldo authoritative, sinkronisasi multi-perangkat, dan laporan keuangan belum diaktifkan. Jangan gunakan tampilan ini sebagai bukti saldo aktual.</p>
        </section>
      </main>

      <footer className="footer">PFM · Financial clarity. Data integrity. Controlled progress.</footer>
    </div>
  );
}
