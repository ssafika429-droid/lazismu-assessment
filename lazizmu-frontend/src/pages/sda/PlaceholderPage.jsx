import { useNavigate } from "react-router-dom";

export default function PlaceholderPage({ title }) {
  const navigate = useNavigate();
  return (
    <div style={{ padding: "40px", fontFamily: "sans-serif", backgroundColor: "#f4f6f9", minHeight: "100vh" }}>
      <div style={{ backgroundColor: "white", padding: "30px", borderRadius: "12px", border: "1px solid #e2e8f0", maxWidth: "600px" }}>
        <h2 style={{ color: "#0f172a", marginTop: 0 }}>Halaman {title}</h2>
        <p style={{ color: "#64748b", fontSize: "14px" }}>Halaman ini sedang dipersiapkan dan akan segera terhubung dengan sistem asesmen Lazismu.</p>
        <button 
          onClick={() => navigate("/dashboard")} 
          style={{ backgroundColor: "#ff5722", color: "white", border: "none", padding: "10px 20px", borderRadius: "8px", fontWeight: "bold", cursor: "pointer", marginTop: "10px" }}
        >
          ← Kembali ke Dashboard
        </button>
      </div>
    </div>
  );
}