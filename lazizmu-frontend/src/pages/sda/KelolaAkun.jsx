import { useCallback, useEffect, useState } from "react";
import SidebarDinamis from "../../layouts/SidebarDinamis";
import NavbarHeader from "../../layouts/NavbarHeader";
import { useAuth } from "../../auth/auth";
import { accountService, getApiErrorMessage } from "../../services/api";
import "../../styles/global.css";
import Alert from "../../components/Alert";

const ROLE_OPTIONS = [
  { value: "sda", label: "SDA" },
  { value: "kadiv", label: "Kadiv" },
  { value: "manager", label: "Manager" },
];

const roleLabel = (name) => ROLE_OPTIONS.find((role) => role.value === name)?.label || name || "-";

const card = { margin: "0 24px 20px", padding: 20, background: "white", border: "1px solid #e2e8f0", borderRadius: 10 };
const input = { padding: "8px 10px", border: "1px solid #cbd5e1", borderRadius: 6 };
const button = { padding: "6px 10px", background: "white", border: "1px solid #cbd5e1", borderRadius: 6, cursor: "pointer" };
const primary = { ...button, background: "#0f766e", borderColor: "#0f766e", color: "white" };
const danger = { ...button, background: "#b91c1c", borderColor: "#b91c1c", color: "white" };
const chip = (color) => ({ display: "inline-block", padding: "2px 8px", borderRadius: 999, fontSize: 12, background: color, color: "#0f172a" });

// Kelola Akun (khusus SDA): identitas selalu dipilih dari data karyawan yang sudah ada.
// Frontend hanya memberi kemudahan; aturan satu karyawan satu akun, hak akses, dan audit dijaga server.
export default function KelolaAkun() {
  const { user: me } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState(null);
  const [secret, setSecret] = useState(null);

  // Daftar akun
  const [filters, setFilters] = useState({ search: "", role: "", status: "", linked: "" });
  const [appliedFilters, setAppliedFilters] = useState(filters);
  const [page, setPage] = useState(1);
  const [accounts, setAccounts] = useState([]);
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  // Pencarian identitas (untuk membuat akun baru dan menautkan akun lama)
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [employees, setEmployees] = useState(null);
  const [searching, setSearching] = useState(false);
  const [roleByEmployee, setRoleByEmployee] = useState({});
  const [linkTarget, setLinkTarget] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const params = { page, per_page: 15 };
    Object.entries(appliedFilters).forEach(([key, value]) => {
      if (value) params[key] = value;
    });

    accountService
      .list(params)
      .then((response) => {
        if (cancelled) return;
        setAccounts(response.data?.data ?? []);
        setMeta(response.data?.meta ?? { current_page: 1, last_page: 1, total: 0 });
        setLoading(false);
      })
      .catch((requestError) => {
        if (cancelled) return;
        setError(getApiErrorMessage(requestError, "Daftar akun belum dapat dimuat."));
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [appliedFilters, page, reloadKey]);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  const runSearch = async (event) => {
    event?.preventDefault();
    setError("");
    setSearching(true);
    try {
      const response = await accountService.searchEmployees({ search: employeeSearch.trim(), per_page: 10 });
      setEmployees(response.data?.data ?? []);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Pencarian karyawan gagal."));
    } finally {
      setSearching(false);
    }
  };

  const applyFilters = (event) => {
    event.preventDefault();
    setLoading(true);
    setPage(1);
    setAppliedFilters(filters);
  };

  const perform = async (action, successMessage) => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await action();
      setDialog(null);
      setMessage(successMessage(response.data));
      if (response.data?.temporary_password) {
        setSecret({
          username: response.data.data?.username,
          name: response.data.data?.name,
          password: response.data.temporary_password,
          emailCopied: response.data.email_copied,
        });
      }
      reload();
      if (employees) runSearch();
      return response;
    } catch (requestError) {
      setDialog(null);
      setError(getApiErrorMessage(requestError, "Tindakan belum dapat diproses."));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const confirmDialog = () => {
    if (!dialog) return;
    const { type, account, employee, role } = dialog;
    if (type === "create") return perform(() => accountService.create({ employee_id: employee.id, role }), (data) => data.message);
    if (type === "link") {
      return perform(() => accountService.link(account.id, { employee_id: employee.id }), (data) => data.message).then(() => setLinkTarget(null));
    }
    if (type === "unlink") return perform(() => accountService.unlink(account.id), (data) => data.message);
    if (type === "role") return perform(() => accountService.updateRole(account.id, { role }), (data) => data.message);
    if (type === "reset") return perform(() => accountService.resetAccess(account.id), (data) => data.message);
    if (type === "deactivate") return perform(() => accountService.deactivate(account.id), (data) => data.message);
    if (type === "activate") return perform(() => accountService.activate(account.id), (data) => data.message);
    return null;
  };

  const dialogText = () => {
    if (!dialog) return null;
    const { type, account, employee, role } = dialog;
    const who = account ? `${account.name} (${account.username})` : "";
    const identity = employee ? `${employee.name} (kode ${employee.employee_code})` : "";
    switch (type) {
      case "create":
        return { title: "Buat akun", body: `Buat akun untuk ${identity} dengan peran ${roleLabel(role)}? Password sementara akan ditampilkan satu kali.`, action: "Buat akun" };
      case "link":
        return { title: "Tautkan akun ke karyawan", body: `Tautkan akun ${who} ke karyawan ${identity}? Pastikan orangnya benar. Nama, email, peran, dan password akun tidak berubah.`, action: "Tautkan" };
      case "unlink":
        return { title: "Lepas tautan", body: `Lepas tautan akun ${who} dari data karyawan ${account.employee?.name} (kode ${account.employee?.employee_code})? Akun dan riwayat tidak dihapus.`, action: "Lepas tautan" };
      case "role":
        return { title: "Ubah peran", body: `Ubah peran ${who} dari ${roleLabel(account.role?.name)} menjadi ${roleLabel(role)}? Pengguna akan keluar dari semua sesi dan harus masuk kembali.`, action: "Ubah peran" };
      case "reset":
        return { title: "Reset akses", body: `Reset akses ${who}? Password lama tidak berlaku, semua sesi dikeluarkan, dan password sementara baru ditampilkan satu kali.`, action: "Reset akses", danger: true };
      case "deactivate":
        return { title: "Nonaktifkan akun", body: `Nonaktifkan ${who}? Pengguna tidak bisa masuk dan semua sesinya dikeluarkan. Riwayat asesmen tetap tersimpan.`, action: "Nonaktifkan", danger: true };
      case "activate":
        return { title: "Aktifkan akun", body: `Aktifkan kembali ${who}? Pengguna harus masuk dengan password yang berlaku.`, action: "Aktifkan" };
      default:
        return null;
    }
  };

  const text = dialogText();
  const isSelf = (account) => Number(account.id) === Number(me?.id);

  return (
    <div style={{ display: "flex", width: "100%", minHeight: "100vh", backgroundColor: "#f4f6f9" }}>
      <SidebarDinamis isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <main className="accounts-main" style={{ flex: 1, minWidth: 0, marginLeft: 230, paddingBottom: 24 }}>
        <style>{`@media (max-width: 1024px) { .accounts-main { margin-left: 0 !important; width: 100%; } }`}</style>
        <NavbarHeader
          breadcrumbText={<>Lazismu &gt; SDA &gt; <strong>Kelola Akun</strong></>}
          onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
        />

        <div style={{ margin: "20px 24px 12px" }}>
          <h1 style={{ margin: 0, fontSize: 20, color: "#0f172a" }}>Kelola Akun</h1>
          <p style={{ margin: "6px 0 0", color: "#475569" }}>
            Satu karyawan satu akun. Identitas diambil dari Data Karyawan; tidak perlu mengetik ulang.
          </p>
        </div>

        {error && <Alert variant="error">{error}</Alert>}
        {message && <Alert variant="success">{message}</Alert>}

        <section style={card} aria-labelledby="buat-akun-judul">
          <h2 id="buat-akun-judul" style={{ margin: "0 0 10px", fontSize: 16 }}>Buat akun dari data karyawan</h2>
          <form onSubmit={runSearch} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input
              aria-label="Cari karyawan (kode atau nama)"
              placeholder="Cari kode karyawan atau nama"
              value={employeeSearch}
              onChange={(event) => setEmployeeSearch(event.target.value)}
              style={{ ...input, flex: "1 1 260px" }}
            />
            <button type="submit" style={primary} disabled={searching}>{searching ? "Mencari..." : "Cari karyawan"}</button>
          </form>

          {employees && employees.length === 0 && <p style={{ color: "#475569" }}>Tidak ada karyawan yang cocok.</p>}
          {employees && employees.length > 0 && (
            <table style={{ width: "100%", marginTop: 12, borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ textAlign: "left", color: "#475569" }}>
                  <th>Kode</th><th>Nama</th><th>Jabatan / Status</th><th>Akun</th><th />
                </tr>
              </thead>
              <tbody>
                {employees.map((employee) => (
                  <tr key={employee.id} style={{ borderTop: "1px solid #e2e8f0" }}>
                    <td>{employee.employee_code}</td>
                    <td>{employee.name}</td>
                    <td>{employee.position} · {employee.status}</td>
                    <td>
                      {employee.account
                        ? <span style={chip("#e2e8f0")}>Sudah punya akun: {employee.account.username}</span>
                        : <span style={chip("#dcfce7")}>Belum punya akun</span>}
                    </td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      {linkTarget ? (
                        <button
                          type="button"
                          style={button}
                          disabled={Boolean(employee.account)}
                          aria-label={`Pilih ${employee.name} untuk ditautkan`}
                          onClick={() => setDialog({ type: "link", account: linkTarget, employee })}
                        >
                          Pilih untuk ditautkan
                        </button>
                      ) : !employee.account ? (
                        <>
                          <select
                            aria-label={`Peran akun ${employee.name}`}
                            value={roleByEmployee[employee.id] || ""}
                            onChange={(event) => setRoleByEmployee((current) => ({ ...current, [employee.id]: event.target.value }))}
                            style={input}
                          >
                            <option value="">Pilih peran</option>
                            {ROLE_OPTIONS.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}
                          </select>{" "}
                          <button
                            type="button"
                            style={primary}
                            disabled={!roleByEmployee[employee.id]}
                            aria-label={`Buat akun untuk ${employee.name}`}
                            onClick={() => setDialog({ type: "create", employee, role: roleByEmployee[employee.id] })}
                          >
                            Buat akun
                          </button>
                        </>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {linkTarget && (
            <p role="note" style={{ marginTop: 10, color: "#92400e" }}>
              Memilih karyawan untuk akun <strong>{linkTarget.name} ({linkTarget.username})</strong>.{" "}
              <button type="button" style={button} onClick={() => setLinkTarget(null)}>Batal menautkan</button>
            </p>
          )}
        </section>

        <section style={card} aria-labelledby="daftar-akun-judul">
          <h2 id="daftar-akun-judul" style={{ margin: "0 0 10px", fontSize: 16 }}>Daftar akun</h2>
          <form onSubmit={applyFilters} style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
            <input aria-label="Cari akun" placeholder="Cari username, nama, atau kode" value={filters.search} onChange={(event) => setFilters({ ...filters, search: event.target.value })} style={{ ...input, flex: "1 1 220px" }} />
            <select aria-label="Filter peran" value={filters.role} onChange={(event) => setFilters({ ...filters, role: event.target.value })} style={input}>
              <option value="">Semua peran</option>
              {ROLE_OPTIONS.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}
            </select>
            <select aria-label="Filter status" value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })} style={input}>
              <option value="">Semua status</option>
              <option value="active">Aktif</option>
              <option value="inactive">Nonaktif</option>
            </select>
            <select aria-label="Filter penautan" value={filters.linked} onChange={(event) => setFilters({ ...filters, linked: event.target.value })} style={input}>
              <option value="">Tertaut dan belum</option>
              <option value="yes">Sudah tertaut ke karyawan</option>
              <option value="no">Belum tertaut</option>
            </select>
            <button type="submit" style={primary}>Terapkan</button>
          </form>

          {loading ? (
            <p role="status">Memuat akun...</p>
          ) : accounts.length === 0 ? (
            <p style={{ color: "#475569" }}>Tidak ada akun yang cocok dengan filter.</p>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ textAlign: "left", color: "#475569" }}>
                    <th>Akun</th><th>Karyawan</th><th>Peran</th><th>Status</th><th>Login terakhir</th><th>Tindakan</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((account) => (
                    <tr key={account.id} data-testid={`akun-${account.username}`} style={{ borderTop: "1px solid #e2e8f0", verticalAlign: "top" }}>
                      <td><strong>{account.username}</strong><br />{account.name}</td>
                      <td>
                        {account.employee
                          ? <>{account.employee.employee_code}<br />{account.employee.name}</>
                          : <span style={chip("#fef3c7")}>Belum tertaut</span>}
                      </td>
                      <td>{roleLabel(account.role?.name)}</td>
                      <td>
                        <span style={chip(account.is_active ? "#dcfce7" : "#fee2e2")}>{account.is_active ? "Aktif" : "Nonaktif"}</span>
                        {account.must_change_password && <><br /><span style={chip("#e0f2fe")}>Wajib ganti password</span></>}
                      </td>
                      <td>{account.last_login_at ? new Date(account.last_login_at).toLocaleString("id-ID") : "Belum pernah"}</td>
                      <td style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        {!account.employee && (
                          <button type="button" style={button} onClick={() => { setLinkTarget(account); setEmployees(null); setEmployeeSearch(""); window.scrollTo?.({ top: 0, behavior: "smooth" }); }}>
                            Tautkan karyawan
                          </button>
                        )}
                        {account.employee && (
                          <button type="button" style={button} onClick={() => setDialog({ type: "unlink", account })}>Lepas tautan</button>
                        )}
                        <select
                          aria-label={`Ubah peran ${account.username}`}
                          value=""
                          disabled={isSelf(account)}
                          onChange={(event) => event.target.value && setDialog({ type: "role", account, role: event.target.value })}
                          style={input}
                        >
                          <option value="">Ubah peran</option>
                          {ROLE_OPTIONS.filter((role) => role.value !== account.role?.name).map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}
                        </select>
                        <button type="button" style={button} disabled={isSelf(account)} onClick={() => setDialog({ type: "reset", account })}>Reset akses</button>
                        {account.is_active
                          ? <button type="button" style={button} disabled={isSelf(account)} onClick={() => setDialog({ type: "deactivate", account })}>Nonaktifkan</button>
                          : <button type="button" style={button} onClick={() => setDialog({ type: "activate", account })}>Aktifkan</button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 12 }}>
            <button type="button" style={button} disabled={meta.current_page <= 1} onClick={() => setPage((current) => current - 1)}>Sebelumnya</button>
            <span>Halaman {meta.current_page} dari {meta.last_page} · {meta.total} akun</span>
            <button type="button" style={button} disabled={meta.current_page >= meta.last_page} onClick={() => setPage((current) => current + 1)}>Berikutnya</button>
          </div>
        </section>

        {text && (
          <div role="dialog" aria-modal="true" aria-label={text.title} style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.45)", display: "grid", placeItems: "center", zIndex: 50 }}>
            <div style={{ background: "white", borderRadius: 10, padding: 20, maxWidth: 440, width: "calc(100% - 32px)" }}>
              <h3 style={{ margin: "0 0 8px" }}>{text.title}</h3>
              <p style={{ margin: "0 0 16px", lineHeight: 1.5 }}>{text.body}</p>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button type="button" style={button} disabled={busy} onClick={() => setDialog(null)}>Batal</button>
                <button type="button" style={text.danger ? danger : primary} disabled={busy} onClick={confirmDialog}>{busy ? "Memproses..." : text.action}</button>
              </div>
            </div>
          </div>
        )}

        {secret && (
          <div role="dialog" aria-modal="true" aria-label="Password sementara" style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.55)", display: "grid", placeItems: "center", zIndex: 60 }}>
            <div style={{ background: "white", borderRadius: 10, padding: 20, maxWidth: 460, width: "calc(100% - 32px)" }}>
              <h3 style={{ margin: "0 0 8px" }}>Password sementara</h3>
              <p style={{ margin: "0 0 10px", lineHeight: 1.5 }}>
                Akun <strong>{secret.username}</strong> ({secret.name}). Berikan username dan password ini langsung kepada orangnya.
                <strong> Password hanya ditampilkan sekarang</strong> dan tidak dapat dilihat lagi; pengguna wajib menggantinya saat login pertama.
              </p>
              {secret.emailCopied === false && (
                <p style={{ margin: "0 0 10px", color: "#92400e" }}>Email karyawan tidak disalin ke akun (kosong, tidak valid, atau sudah dipakai akun lain).</p>
              )}
              <code data-testid="temporary-password" style={{ display: "block", padding: 12, background: "#f1f5f9", borderRadius: 6, fontSize: 18, letterSpacing: 1, userSelect: "all" }}>{secret.password}</code>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 14 }}>
                <button type="button" style={button} onClick={() => navigator.clipboard?.writeText(secret.password)}>Salin password</button>
                <button type="button" style={primary} onClick={() => setSecret(null)}>Sudah dicatat, tutup</button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
