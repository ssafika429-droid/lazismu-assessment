import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import fotoGedung from "../assets/zakat-central.jpg";
import logoHome from "../assets/logo-home.png";
import { useAuth } from "../auth/auth";
import { getApiErrorMessage } from "../services/api";

export default function Home() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, status, login } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    if (status === "authenticated" && user?.role) {
      const dashboard = {
        sda: "/dashboard",
        kadiv: "/kadiv/dashboard",
        manager: "/manager/dashboard",
      }[user.role];
      if (dashboard) navigate(dashboard, { replace: true });
    }
  }, [navigate, status, user]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setErrorMessage("");
    if (!username.trim() || !password) {
      setErrorMessage("Username/email dan kata sandi wajib diisi.");
      return;
    }

    setIsSubmitting(true);
    try {
      const authenticatedUser = await login({ username, password });
      const dashboard = {
        sda: "/dashboard",
        kadiv: "/kadiv/dashboard",
        manager: "/manager/dashboard",
      }[authenticatedUser.role];
      navigate(dashboard, { replace: true });
    } catch (error) {
      setErrorMessage(
        getApiErrorMessage(error, "Login gagal."),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <style>
        {`
          @media (max-width: 900px) {
            .home-hero-panel {
              flex: 1 1 54% !important;
              min-width: 0;
              padding: 28px 24px !important;
            }
            .home-login-panel {
              flex: 0 1 46% !important;
              min-width: 0;
              padding: 24px 16px !important;
            }
            .home-hero-content {
              min-width: 0;
              width: 100%;
            }
            .home-heading {
              font-size: 30px !important;
              overflow-wrap: anywhere;
            }
            .home-description,
            .home-feedback {
              overflow-wrap: anywhere;
            }
            .home-features {
              flex-wrap: wrap;
              gap: 12px !important;
            }
            .home-feature {
              flex: 1 1 145px;
              min-width: 0;
            }
            .home-feature span {
              overflow-wrap: anywhere;
            }
            .home-login-card {
              min-width: 0;
              padding: 28px 22px !important;
            }
            .home-login-title,
            .home-login-description {
              overflow-wrap: anywhere;
            }
            .home-login-input {
              min-height: 44px;
            }
            .home-login-submit {
              min-height: 48px;
              touch-action: manipulation;
            }
            .home-password-reset {
              display: inline-block;
              padding: 8px 0;
            }
          }
          @media (max-width: 600px) {
            .home-login-shell {
              min-height: 100vh !important;
              height: auto;
              flex-direction: column;
              overflow: visible !important;
            }
            .home-hero-panel {
              flex: none !important;
              width: 100%;
              box-sizing: border-box;
              padding: 14px 16px 10px !important;
            }
            .home-brand-logo {
              height: 44px !important;
            }
            .home-hero-content {
              margin: 8px 0 !important;
            }
            .home-hero-content > span {
              margin-bottom: 6px !important;
              padding: 3px 8px !important;
              font-size: 10px !important;
              max-width: 100%;
              overflow-wrap: anywhere;
            }
            .home-heading {
              font-size: 21px !important;
              line-height: 1.1 !important;
              margin-bottom: 6px !important;
            }
            .home-description {
              font-size: 12px !important;
              line-height: 1.35 !important;
              margin-bottom: 10px !important;
            }
            .home-features {
              display: grid !important;
              grid-template-columns: repeat(2, minmax(0, 1fr));
              gap: 5px 4px !important;
            }
            .home-feature {
              flex: none;
              align-items: flex-start !important;
              gap: 6px !important;
              font-size: 10px !important;
            }
            .home-feature-icon {
              flex: 0 0 22px;
              width: 22px !important;
              height: 22px !important;
            }
            .home-footer {
              margin-top: 6px;
              font-size: 10px !important;
            }
            .home-login-panel {
              flex: none !important;
              width: 100%;
              box-sizing: border-box;
              padding: 20px 16px 28px !important;
              border-left: 0 !important;
              border-top: 1px solid rgba(255, 255, 255, 0.1);
            }
            .home-login-card {
              width: 100%;
              max-width: 420px !important;
              padding: 22px 18px !important;
              border-radius: 14px !important;
            }
            .home-login-title {
              font-size: 19px !important;
            }
            .home-login-description {
              margin-bottom: 18px !important;
            }
            .home-login-form {
              gap: 12px !important;
            }
            .home-login-input {
              min-height: 44px;
            }
            .home-login-submit {
              min-height: 48px;
              touch-action: manipulation;
            }
            .home-password-reset {
              display: inline-block;
              padding: 8px 0;
            }
          }
        `}
      </style>
      <div className="home-login-shell" style={{
        minHeight: "100vh",
        width: "100%",
        display: "flex",
        fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif",
        position: "relative",
        backgroundColor: "#0b3c36",
        overflow: "hidden"
      }}>
      
      {/* SISI KIRI: BACKGROUND FOTO GEDUNG + GRADASI + TEKS */}
      <div className="home-hero-panel" style={{
        flex: "1.2",
        backgroundImage: `linear-gradient(135deg, rgba(11, 60, 54, 0.92) 0%, rgba(11, 60, 54, 0.75) 60%, rgba(11, 60, 54, 0.5) 100%), url(${fotoGedung})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
        padding: "40px 60px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        color: "white"
      }}>
        
        {/* LOGO LAZISMU */}
        <div style={{ textAlign: "center", marginBottom: "10px" }}>
          <img 
            className="home-brand-logo"
            src={logoHome} 
            alt="Lazismu" 
            style={{ 
              height: "85px",
              width: "auto", 
              objectFit: "contain",
              filter: "drop-shadow(0px 2px 6px rgba(0, 0, 0, 0.4))",
            }} 
          />
        </div>

        {/* TEKS UTAMA BANNER */}
        <div className="home-hero-content" style={{ margin: "auto 0", maxWidth: "560px", textAlign: "left" }}>
          <span style={{
            backgroundColor: "rgba(249, 115, 22, 0.2)",
            color: "#f97316",
            border: "1px solid rgba(249, 115, 22, 0.4)",
            padding: "6px 14px",
            borderRadius: "20px",
            fontSize: "12px",
            fontWeight: "bold",
            display: "inline-block",
            marginBottom: "16px"
          }}>
            ✦ Sistem Penilaian &amp; Evaluasi Kinerja Amil
          </span>

          <h1 className="home-heading" style={{ fontSize: "38px", fontWeight: "bold", lineHeight: "1.25", margin: "0 0 16px 0", color: "white" }}>
            Bersama Menguatkan <span style={{ color: "#f97316" }}>Kepedulian</span>, Mewujudkan Kebaikan
          </h1>

          <p className="home-description" style={{ fontSize: "14px", color: "#e2e8f0", lineHeight: "1.6", margin: "0 0 30px 0" }}>
            Sistem Penilaian Lazismu hadir untuk mendukung proses penilaian kinerja amil yang transparan, akuntabel, dan bermanfaat bagi umat.
          </p>

          {/* 3 INDIKATOR FITUR */}
          <div className="home-features" style={{ display: "flex", gap: "24px" }}>
            <div className="home-feature" style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "12px" }}>
              <div className="home-feature-icon" style={{ backgroundColor: "rgba(255,255,255,0.15)", width: "32px", height: "32px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center" }}>🛡️</div>
              <span>Transparan &amp; Akuntabel</span>
            </div>
            <div className="home-feature" style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "12px" }}>
              <div className="home-feature-icon" style={{ backgroundColor: "rgba(255,255,255,0.15)", width: "32px", height: "32px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center" }}>⚡</div>
              <span>Mudah Digunakan</span>
            </div>
            <div className="home-feature" style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "12px" }}>
              <div className="home-feature-icon" style={{ backgroundColor: "rgba(255,255,255,0.15)", width: "32px", height: "32px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center" }}>💚</div>
              <span>Untuk Kebaikan Bersama</span>
            </div>
          </div>
        </div>

        {/* FOOTER KIRI */}
        <div className="home-footer" style={{ fontSize: "11px", color: "#94a3b8" }}>
          &copy; 2026 Lazismu Jawa Tengah. All rights reserved.
        </div>
      </div>

      {/* SISI KANAN: FORM LOGIN */}
      <div className="home-login-panel" style={{
        flex: "0.8",
        backgroundColor: "rgba(8, 45, 40, 0.4)",
        backdropFilter: "blur(8px)",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        padding: "40px",
        borderLeft: "1px solid rgba(255, 255, 255, 0.1)"
      }}>
        <div className="home-login-card" style={{
          backgroundColor: "white",
          borderRadius: "16px",
          padding: "36px 30px",
          width: "100%",
          maxWidth: "380px",
          boxShadow: "0 20px 40px rgba(0,0,0,0.3)"
        }}>
          
          <h2 className="home-login-title" style={{ fontSize: "20px", color: "#0f172a", margin: "0 0 6px 0", fontWeight: "bold" }}>
            Akses Sistem Penilaian
          </h2>
          <p className="home-login-description" style={{ fontSize: "12px", color: "#64748b", margin: "0 0 24px 0" }}>
            Silakan masukkan kredensial akun Anda untuk masuk.
          </p>

          <form className="home-login-form" onSubmit={handleLogin} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            {location.state?.message && (
              <p className="home-feedback" role="status" style={{ margin: 0, color: "#166534", fontSize: "12px" }}>
                {location.state.message}
              </p>
            )}
            {errorMessage && (
              <p className="home-feedback" role="alert" style={{ margin: 0, color: "#b91c1c", fontSize: "12px" }}>
                {errorMessage}
              </p>
            )}
            <div>
              <label style={{ fontSize: "11px", fontWeight: "bold", color: "#475569", display: "block", marginBottom: "6px" }}>
                EMAIL / USERNAME
              </label>
              <input 
                className="home-login-input"
                type="text" 
                required
                placeholder="Email atau username akun"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                style={{
                  width: "100%",
                  padding: "12px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  fontSize: "13px",
                  boxSizing: "border-box",
                  backgroundColor: "#f8fafc",
                  outline: "none"
                }}
              />
            </div>

            <div>
              <label style={{ fontSize: "11px", fontWeight: "bold", color: "#475569", display: "block", marginBottom: "6px" }}>
                PASSWORD
              </label>
              <input 
                className="home-login-input"
                type="password" 
                required
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={{
                  width: "100%",
                  padding: "12px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  fontSize: "13px",
                  boxSizing: "border-box",
                  backgroundColor: "#f8fafc",
                  outline: "none"
                }}
              />
            </div>

            <button 
              className="home-login-submit"
              type="submit" 
              disabled={isSubmitting || status === "checking"}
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
                boxShadow: "0 4px 12px rgba(249, 115, 22, 0.3)"
              }}
            >
              {isSubmitting ? "MEMPROSES..." : "MASUK"}
            </button>

            <div style={{ textAlign: "right", marginTop: "4px" }}>
              <span 
                className="home-password-reset"
                onClick={() => navigate("/lupa-password")} 
                style={{ fontSize: "11px", color: "#f97316", textDecoration: "none", cursor: "pointer", fontWeight: "bold" }}
              >
                Lupa Kata Sandi?
              </span>
            </div>
          </form>

        </div>
      </div>

      </div>
    </>
  );
}