import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../auth/auth";
import { authService, getApiErrorMessage } from "../../services/api";
import Alert from "../../components/Alert";

const DASHBOARD_BY_ROLE = {
  sda: "/dashboard",
  kadiv: "/kadiv/dashboard",
  manager: "/manager/dashboard",
};

// Halaman wajib untuk akun dengan password sementara (dibuat atau direset SDA).
// Sengaja tanpa sidebar/menu: sebelum password diganti, pengguna hanya bisa mengganti atau keluar.
export default function GantiPassword() {
  const navigate = useNavigate();
  const { user, refreshSession, logout } = useAuth();
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const forced = Boolean(user?.must_change_password);

  const submit = async (event) => {
    event.preventDefault();
    setError("");

    if (!current || !password || !confirmation) {
      setError("Semua kolom wajib diisi.");
      return;
    }
    if (password.length < 8) {
      setError("Password baru minimal 8 karakter.");
      return;
    }
    if (password !== confirmation) {
      setError("Password baru dan konfirmasinya tidak sama.");
      return;
    }
    if (password === current) {
      setError("Password baru harus berbeda dari password saat ini.");
      return;
    }

    setBusy(true);
    try {
      await authService.changePassword({
        current_password: current,
        password,
        password_confirmation: confirmation,
      });
      const refreshed = await refreshSession();
      navigate(DASHBOARD_BY_ROLE[refreshed?.role] || "/login", { replace: true });
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Password belum dapat diganti."));
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    try {
      await logout();
    } finally {
      navigate("/login", { replace: true });
    }
  };

  const field = { display: "block", width: "100%", boxSizing: "border-box", padding: "9px 10px", marginTop: 4, border: "1px solid #cbd5e1", borderRadius: 6 };

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#f4f6f9", padding: 16 }}>
      <form onSubmit={submit} noValidate style={{ width: "100%", maxWidth: 420, background: "white", border: "1px solid #e2e8f0", borderRadius: 10, padding: 24 }}>
        <h1 style={{ margin: "0 0 8px", fontSize: 20, color: "#0f172a" }}>Ganti password</h1>
        <p style={{ margin: "0 0 16px", color: "#475569", lineHeight: 1.5 }}>
          {forced
            ? "Akun Anda memakai password sementara dari SDA. Buat password baru sebelum memakai aplikasi."
            : "Masukkan password saat ini, lalu buat password baru."}
        </p>

        {error && <Alert variant="error">{error}</Alert>}

        <label style={{ display: "block", marginBottom: 12 }}>
          {forced ? "Password sementara" : "Password saat ini"}
          <input type="password" autoComplete="current-password" value={current} onChange={(event) => setCurrent(event.target.value)} style={field} />
        </label>
        <label style={{ display: "block", marginBottom: 12 }}>
          Password baru
          <input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} style={field} />
        </label>
        <label style={{ display: "block", marginBottom: 16 }}>
          Ulangi password baru
          <input type="password" autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} style={field} />
        </label>

        <div style={{ display: "flex", gap: 8 }}>
          <button type="submit" disabled={busy} style={{ flex: 1, padding: "10px 12px", background: "#0f766e", color: "white", border: 0, borderRadius: 6, cursor: "pointer" }}>
            {busy ? "Menyimpan..." : "Simpan password baru"}
          </button>
          <button type="button" onClick={signOut} style={{ padding: "10px 12px", background: "white", border: "1px solid #cbd5e1", borderRadius: 6, cursor: "pointer" }}>
            Keluar
          </button>
        </div>
      </form>
    </main>
  );
}
