import { useState } from 'react';
import SidebarDinamis from "../layouts/SidebarDinamis";
import NavbarHeader from "../layouts/NavbarHeader";
import '../styles/global.css';

export default function PageTemplate({ title, category, description, children }) {
  // STATE WAJIB UNTUK TOMBOL GARIS TIGA (HAMBURGER)
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <>
      {/* CSS RESPONSIF KONTEN UTAMA */}
      <style>
        {`
          .main-content-area {
            margin-left: 230px;
            width: calc(100vw - 230px);
          }
          @media (max-width: 1024px) {
            .main-content-area {
              margin-left: 0 !important;
              width: 100vw !important;
            }
          }
        `}
      </style>

      <div style={{ display: 'flex', minHeight: '100vh', fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif", backgroundColor: '#f4f6f9', width: '100vw' }}>
        
        {/* SIDEBAR KIRI */}
        <SidebarDinamis isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        {/* AREA UTAMA */}
        <main className="main-content-area" style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          
          {/* HEADER ATAS */}
          <NavbarHeader 
            breadcrumbText={
              <>Lazismu &gt; {category || 'Penilaian'} &gt; <strong style={{ color: '#0f172a', fontSize: '13px' }}>{title}</strong></>
            }
            onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          />

          {/* CONTAINER KONTEN */}
          <div style={{ padding: '24px', overflowY: 'auto' }}>
            <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '20px 24px', border: '1px solid #e2e8f0', marginBottom: '20px' }}>
              <h2 style={{ margin: 0, fontSize: '18px', color: '#0f172a', fontWeight: 'bold' }}>{title}</h2>
              <p style={{ margin: '4px 0 0 0', color: '#64748b', fontSize: '12px' }}>{description}</p>
            </div>

            {children}
          </div>

        </main>

      </div>
    </>
  );
}