import { useState } from "react";
import SidebarDinamis from "../../layouts/SidebarDinamis";
import NavbarHeader from "../../layouts/NavbarHeader";
import "../../styles/global.css";

export default function KelolaAkun() {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div style={{ display: "flex", width: "100%", minHeight: "100vh", backgroundColor: "#f4f6f9" }}>
      <SidebarDinamis isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <main className="accounts-main" style={{ flex: 1, minWidth: 0, marginLeft: 230 }}>
        <style>
          {`
            @media (max-width: 1024px) {
              .accounts-main {
                margin-left: 0 !important;
                width: 100%;
              }
            }
          `}
        </style>
        <NavbarHeader
          breadcrumbText={<>Lazismu &gt; SDA &gt; <strong>Kelola Akun</strong></>}
          onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
        />
        <section style={{ margin: 24, padding: 24, backgroundColor: "white", border: "1px solid #e2e8f0", borderRadius: 10 }}>
          <h1 style={{ margin: "0 0 12px", fontSize: 18, color: "#0f172a" }}>Pembuatan akun belum tersedia</h1>
          <p role="status" style={{ margin: 0, color: "#475569", lineHeight: 1.6 }}>
            Backend belum menyediakan endpoint provisioning akun. Form dinonaktifkan sampai
            kebijakan pemberi akses, penetapan role dan divisi, serta kredensial awal dan
            pemulihan akun disetujui.
          </p>
        </section>
      </main>
    </div>
  );
}
