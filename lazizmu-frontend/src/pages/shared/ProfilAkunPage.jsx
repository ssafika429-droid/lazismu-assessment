import { useState } from "react";
import NavbarHeader from "../../layouts/NavbarHeader";
import { useAuth } from "../../auth/auth";

const roleLabels = {
  sda: "SDA / Penilai",
  kadiv: "Kepala Divisi",
  manager: "Manager Eksekutif",
};

export default function ProfilAkunPage({ Sidebar }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user } = useAuth();
  const roleName = roleLabels[user?.role] || "Tidak tersedia";
  const userName = user?.name || "Nama tidak tersedia";
  const initials = userName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  const hasAccountStatus = user?.is_active != null;
  const isActive = Boolean(user?.is_active);
  const accountStatus = hasAccountStatus
    ? isActive ? "Aktif" : "Nonaktif"
    : "Status tidak tersedia";

  return (
    <>
      <style>
        {`
          .profile-main-content {
            margin-left: 230px;
            width: calc(100vw - 230px);
            box-sizing: border-box;
          }
          .profile-page-content {
            width: 100%;
            max-width: 1040px;
            margin: 0 auto;
            padding: 28px 32px;
            font-family: 'Segoe UI', sans-serif;
          }
          .profile-header-card,
          .profile-info-card {
            background: #ffffff;
            border: 1px solid #e2e8f0;
            border-radius: 14px;
            box-shadow: 0 2px 8px rgba(15, 23, 42, 0.04);
          }
          .profile-header-card {
            display: flex;
            align-items: center;
            gap: 18px;
            padding: 22px 24px;
            margin-bottom: 16px;
          }
          .profile-avatar {
            display: flex;
            width: 68px;
            height: 68px;
            flex: 0 0 68px;
            align-items: center;
            justify-content: center;
            border: 1px solid #fed7aa;
            border-radius: 50%;
            background: #fff7ed;
            color: #c2410c;
            font-size: 22px;
            font-weight: 700;
          }
          .profile-identity {
            min-width: 0;
          }
          .profile-name {
            margin: 0 0 4px;
            color: #0f172a;
            font-size: 23px;
            line-height: 1.25;
            font-weight: 700;
            overflow-wrap: anywhere;
          }
          .profile-role {
            margin: 0;
            color: #64748b;
            font-size: 13px;
          }
          .profile-status {
            display: inline-flex;
            align-items: center;
            gap: 7px;
            flex: 0 0 auto;
            margin-left: auto;
            padding: 6px 10px;
            border-radius: 999px;
            font-size: 12px;
            font-weight: 600;
          }
          .profile-status-active {
            background: #ecfdf5;
            color: #047857;
          }
          .profile-status-inactive {
            background: #fef2f2;
            color: #b91c1c;
          }
          .profile-status-unknown {
            background: #f1f5f9;
            color: #475569;
          }
          .profile-status-dot {
            width: 7px;
            height: 7px;
            border-radius: 50%;
            background: currentColor;
          }
          .profile-info-card {
            padding: 20px 24px 24px;
          }
          .profile-info-title {
            margin: 0 0 14px;
            color: #0f172a;
            font-size: 15px;
            font-weight: 700;
          }
          .profile-info-grid {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 12px;
            margin: 0;
          }
          .profile-info-item {
            min-width: 0;
            padding: 12px 14px;
            border: 1px solid #e8edf3;
            border-radius: 10px;
            background: #f8fafc;
          }
          .profile-info-label {
            margin-bottom: 5px;
            color: #64748b;
            font-size: 11px;
          }
          .profile-info-value {
            margin: 0;
            color: #0f172a;
            font-size: 13px;
            line-height: 1.45;
            font-weight: 600;
            overflow-wrap: anywhere;
          }
          @media (max-width: 1024px) {
            .profile-main-content {
              margin-left: 0 !important;
              width: 100vw !important;
            }
          }
          @media (max-width: 600px) {
            .profile-page-content {
              padding: 16px;
            }
            .profile-header-card {
              align-items: flex-start;
              flex-wrap: wrap;
              gap: 14px;
              padding: 18px;
            }
            .profile-avatar {
              width: 58px;
              height: 58px;
              flex-basis: 58px;
              font-size: 19px;
            }
            .profile-identity {
              flex: 1 1 calc(100% - 76px);
              padding-top: 3px;
            }
            .profile-name {
              font-size: 20px;
            }
            .profile-status {
              margin-left: 72px;
            }
            .profile-info-card {
              padding: 18px;
            }
            .profile-info-grid {
              grid-template-columns: minmax(0, 1fr);
              gap: 9px;
            }
          }
        `}
      </style>
      <div style={{ display: "flex", width: "100vw", minHeight: "100vh", backgroundColor: "#f4f6f9", overflowX: "hidden" }}>
        <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
        <main className="profile-main-content" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
          <NavbarHeader
            breadcrumbText={<>Lazismu &gt; {roleName} &gt; <strong style={{ color: "#0f172a" }}>Profil Akun</strong></>}
            onToggleSidebar={() => setSidebarOpen((open) => !open)}
          />
          <div className="profile-page-content">
            <section className="profile-header-card" aria-label="Profil pengguna">
              <div className="profile-avatar" aria-hidden="true">
                {initials || "?"}
              </div>
              <div className="profile-identity">
                <h1 className="profile-name">{userName}</h1>
                <p className="profile-role">{roleName}</p>
              </div>
              <span
                className={`profile-status ${
                  !hasAccountStatus
                    ? "profile-status-unknown"
                    : isActive
                      ? "profile-status-active"
                      : "profile-status-inactive"
                }`}
              >
                <span className="profile-status-dot" aria-hidden="true" />
                {accountStatus}
              </span>
            </section>

            <section className="profile-info-card" aria-labelledby="profile-info-title">
              <h2 className="profile-info-title" id="profile-info-title">Informasi Akun</h2>
              <dl className="profile-info-grid">
                <div className="profile-info-item">
                  <dt className="profile-info-label">Username</dt>
                  <dd className="profile-info-value">{user?.username || "Tidak tersedia"}</dd>
                </div>
                <div className="profile-info-item">
                  <dt className="profile-info-label">Email</dt>
                  <dd className="profile-info-value">{user?.email || "Tidak tersedia"}</dd>
                </div>
                <div className="profile-info-item">
                  <dt className="profile-info-label">Role / Jabatan</dt>
                  <dd className="profile-info-value">{roleName}</dd>
                </div>
                <div className="profile-info-item">
                  <dt className="profile-info-label">Divisi</dt>
                  <dd className="profile-info-value">
                    {user?.division?.name || "Tidak ada divisi yang ditetapkan"}
                  </dd>
                </div>
              </dl>
            </section>
          </div>
        </main>
      </div>
    </>
  );
}
