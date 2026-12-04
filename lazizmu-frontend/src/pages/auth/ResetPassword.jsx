import { useEffect, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  getApiErrorMessage,
  passwordService,
  requestCsrfCookie,
} from "../../services/api";

export default function ResetPassword() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [resetDetails, setResetDetails] = useState(() => ({
    token: searchParams.get("token"),
    email: searchParams.get("email"),
  }));
  const hasResetDetails = Boolean(
    resetDetails.token && resetDetails.email?.trim(),
  );

  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (location.search) {
      navigate(location.pathname, { replace: true, state: location.state });
    }
  }, [location.pathname, location.search, location.state, navigate]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorMessage("");

    if (!hasResetDetails) {
      setErrorMessage("Tautan reset tidak lengkap atau tidak valid.");
      return;
    }

    if (!password || !passwordConfirmation) {
      setErrorMessage("Password baru dan konfirmasi wajib diisi.");
      return;
    }

    if (password !== passwordConfirmation) {
      setErrorMessage("Password dan konfirmasi password tidak sama.");
      return;
    }

    setIsSubmitting(true);

    try {
      await requestCsrfCookie();
      await passwordService.reset({
        token: resetDetails.token,
        email: resetDetails.email,
        password,
        password_confirmation: passwordConfirmation,
      });
      setPassword("");
      setPasswordConfirmation("");
      setResetDetails({ token: null, email: null });
      setSuccess(true);
    } catch (error) {
      const status = error.response?.status;
      const fallback =
        status === 429
          ? "Terlalu banyak percobaan. Silakan coba lagi nanti."
          : status === 500
            ? "Terjadi kesalahan server. Silakan coba lagi nanti."
            : "Gagal mengatur ulang kata sandi.";

      setErrorMessage(getApiErrorMessage(error, fallback));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        width: "100%",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: "#0b3c36",
        fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif",
        padding: "20px",
      }}
    >
      <div
        style={{
          backgroundColor: "white",
          borderRadius: "16px",
          padding: "36px 30px",
          width: "100%",
          maxWidth: "420px",
          boxShadow: "0 20px 40px rgba(0,0,0,0.3)",
        }}
      >
        <h2
          style={{
            fontSize: "20px",
            color: "#0f172a",
            margin: "0 0 6px",
            fontWeight: "bold",
            textAlign: "center",
          }}
        >
          Atur Ulang Kata Sandi
        </h2>

        {success ? (
          <div>
            <p
              role="status"
              style={{
                fontSize: "12px",
                color: "#166534",
                margin: "12px 0 24px",
                textAlign: "center",
              }}
            >
              Password berhasil diperbarui.
            </p>
            <button
              type="button"
              onClick={() => navigate("/login", { replace: true })}
              style={primaryButtonStyle}
            >
              Kembali ke Login
            </button>
          </div>
        ) : !hasResetDetails ? (
          <div>
            <p
              role="alert"
              style={{
                fontSize: "12px",
                color: "#b91c1c",
                margin: "12px 0 24px",
                textAlign: "center",
              }}
            >
              Tautan reset tidak lengkap atau tidak valid.
            </p>
            <div style={{ display: "flex", justifyContent: "center", gap: "16px" }}>
              <button
                type="button"
                onClick={() => navigate("/lupa-password")}
                style={secondaryButtonStyle}
              >
                Minta Tautan Baru
              </button>
              <button
                type="button"
                onClick={() => navigate("/login")}
                style={secondaryButtonStyle}
              >
                Kembali ke Login
              </button>
            </div>
          </div>
        ) : (
          <>
            <p
              style={{
                fontSize: "12px",
                color: "#64748b",
                margin: "0 0 24px",
                textAlign: "center",
              }}
            >
              Masukkan password baru Anda.
            </p>

            <form
              onSubmit={handleSubmit}
              style={{ display: "flex", flexDirection: "column", gap: "16px" }}
            >
              {errorMessage && (
                <p
                  role="alert"
                  style={{ margin: 0, fontSize: "12px", color: "#b91c1c" }}
                >
                  {errorMessage}
                </p>
              )}

              <div>
                <label htmlFor="reset-password" style={labelStyle}>
                  PASSWORD BARU
                </label>
                <input
                  id="reset-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  style={inputStyle}
                />
              </div>

              <div>
                <label htmlFor="reset-password-confirmation" style={labelStyle}>
                  KONFIRMASI PASSWORD BARU
                </label>
                <input
                  id="reset-password-confirmation"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={passwordConfirmation}
                  onChange={(event) => setPasswordConfirmation(event.target.value)}
                  style={inputStyle}
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                style={{
                  ...primaryButtonStyle,
                  backgroundColor: isSubmitting ? "#cbd5e1" : "#f97316",
                  cursor: isSubmitting ? "wait" : "pointer",
                }}
              >
                {isSubmitting ? "MEMPROSES..." : "SIMPAN PASSWORD BARU"}
              </button>

              <div style={{ textAlign: "center", marginTop: "4px" }}>
                <button
                  type="button"
                  onClick={() => navigate("/login")}
                  style={secondaryButtonStyle}
                >
                  Kembali ke Login
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

const labelStyle = {
  fontSize: "11px",
  fontWeight: "bold",
  color: "#475569",
  display: "block",
  marginBottom: "6px",
};

const inputStyle = {
  width: "100%",
  padding: "12px",
  borderRadius: "8px",
  border: "1px solid #cbd5e1",
  fontSize: "13px",
  boxSizing: "border-box",
  backgroundColor: "#f8fafc",
  outline: "none",
};

const primaryButtonStyle = {
  width: "100%",
  backgroundColor: "#f97316",
  color: "white",
  border: "none",
  padding: "12px",
  borderRadius: "8px",
  fontWeight: "bold",
  fontSize: "13px",
  cursor: "pointer",
  marginTop: "6px",
  boxShadow: "0 4px 12px rgba(249, 115, 22, 0.3)",
};

const secondaryButtonStyle = {
  background: "none",
  border: "none",
  padding: 0,
  fontSize: "12px",
  color: "#475569",
  cursor: "pointer",
  fontWeight: "600",
};
