import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  getApiErrorMessage,
  passwordService,
  requestCsrfCookie,
} from "../../services/api";

const SUCCESS_MESSAGE =
  "Permintaan pemulihan kata sandi telah diproses. Jika alamat email terdaftar dan layanan email tersedia, instruksi pemulihan akan dikirim.";

export default function LupaPassword() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    const normalizedEmail = email.trim();
    if (!normalizedEmail) {
      setErrorMessage("Alamat email wajib diisi.");
      return;
    }

    setIsSubmitting(true);

    try {
      await requestCsrfCookie();
      await passwordService.requestReset({ email: normalizedEmail });
      setSuccessMessage(SUCCESS_MESSAGE);
    } catch (error) {
      setErrorMessage(
        getApiErrorMessage(error, "Gagal memproses permintaan pemulihan kata sandi."),
      );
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
          Pemulihan Kata Sandi
        </h2>
        <p
          style={{
            fontSize: "12px",
            color: "#64748b",
            margin: "0 0 24px",
            textAlign: "center",
          }}
        >
          Masukkan alamat email akun untuk meminta instruksi pemulihan.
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
          {successMessage && (
            <p
              role="status"
              style={{ margin: 0, fontSize: "12px", color: "#166534" }}
            >
              {successMessage}
            </p>
          )}

          <div>
            <label
              htmlFor="forgot-password-email"
              style={{
                fontSize: "11px",
                fontWeight: "bold",
                color: "#475569",
                display: "block",
                marginBottom: "6px",
              }}
            >
              ALAMAT EMAIL
            </label>
            <input
              id="forgot-password-email"
              type="email"
              autoComplete="email"
              required
              maxLength={150}
              placeholder="nama@contoh.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              style={{
                width: "100%",
                padding: "12px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                fontSize: "13px",
                boxSizing: "border-box",
                backgroundColor: "#f8fafc",
                outline: "none",
              }}
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            style={{
              backgroundColor: isSubmitting ? "#cbd5e1" : "#f97316",
              color: "white",
              border: "none",
              padding: "12px",
              borderRadius: "8px",
              fontWeight: "bold",
              fontSize: "13px",
              cursor: isSubmitting ? "wait" : "pointer",
              marginTop: "6px",
              boxShadow: "0 4px 12px rgba(249, 115, 22, 0.3)",
            }}
          >
            {isSubmitting ? "MEMPROSES..." : "KIRIM INSTRUKSI"}
          </button>

          <div style={{ textAlign: "center", marginTop: "10px" }}>
            <button
              type="button"
              onClick={() => navigate("/login")}
              style={{
                background: "none",
                border: "none",
                padding: 0,
                fontSize: "12px",
                color: "#475569",
                cursor: "pointer",
                fontWeight: "600",
              }}
            >
              &larr; Kembali ke Login
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
