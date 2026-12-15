
import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "./auth/AuthContext";

// Import ProtectedRoute Component
import ProtectedRoute from "./components/ProtectedRoute";

const Home = lazy(() => import("./pages/Home"));
const LupaPassword = lazy(() => import("./pages/auth/LupaPassword"));
const ResetPassword = lazy(() => import("./pages/auth/ResetPassword"));
const ProfilAkunSda = lazy(() => import("./pages/sda/ProfilAkun"));
const ProfilAkunKadiv = lazy(() => import("./pages/kadiv/ProfilAkun"));
const ProfilAkunManager = lazy(() => import("./pages/manager/ProfilAkun"));
const DashboardSda = lazy(() => import("./pages/sda/Dashboard"));
const DataKaryawan = lazy(() => import("./pages/sda/DataKaryawan"));
const PesertaRekrutmen = lazy(() => import("./pages/sda/PesertaRekrutmen"));
const FormPenilaian = lazy(() => import("./pages/sda/FormPenilaian"));
const DetailAsesmen = lazy(() => import("./pages/sda/DetailAsesmen"));
const KaryawanKontrak = lazy(() => import("./pages/sda/KaryawanKontrak"));
const PromosiSda = lazy(() => import("./pages/sda/PromosiKadiv"));
const PromosiManager = lazy(() => import("./pages/sda/PromosiManager"));
const IndikatorPenilaian = lazy(() => import("./pages/sda/IndikatorPenilaian"));
const FormulirAsesmen = lazy(() => import("./pages/sda/FormulirAsesmen"));
const QuestionBankManagement = lazy(() => import("./pages/sda/QuestionBankManagement"));
const SusunSoalAsesmen = lazy(() => import("./pages/sda/SusunSoalAsesmen"));
const KelolaAsesmen = lazy(() => import("./pages/sda/KelolaAsesmen"));
const LaporanAsesmen = lazy(() => import("./pages/sda/LaporanAsesmen"));
const RiwayatPenilaian = lazy(() => import("./pages/sda/RiwayatPenilaian"));
const KelolaAkun = lazy(() => import("./pages/sda/KelolaAkun"));
const GantiPassword = lazy(() => import("./pages/auth/GantiPassword"));
const NotifikasiSda = lazy(() => import("./pages/sda/Notifikasi"));
const DashboardKadiv = lazy(() => import("./pages/kadiv/DashboardKadiv"));
const ReviewPenilaianKadiv = lazy(() => import("./pages/kadiv/ReviewPenilaian"));
const DetailReviewKadiv = lazy(() => import("./pages/kadiv/DetailReviewKadiv"));
const LaporanDivisi = lazy(() => import("./pages/kadiv/LaporanDivisi"));
const RiwayatReview = lazy(() => import("./pages/kadiv/RiwayatReview"));
const NotifikasiKadiv = lazy(() => import("./pages/kadiv/NotifikasiKadiv"));
const DashboardManager = lazy(() => import("./pages/manager/DashboardManager"));
const DetailManager = lazy(() => import("./pages/manager/DetailManager"));
const ReviewApprovalManager = lazy(() => import("./pages/manager/ReviewApprovalManager"));
const PengajuanPromosiManager = lazy(() => import("./pages/manager/PengajuanPromosiManager"));
const LaporanEksekutifManager = lazy(() => import("./pages/manager/LaporanEksekutifManager"));
const RiwayatArsipManager = lazy(() => import("./pages/manager/RiwayatArsipManager"));
const NotifikasiManager = lazy(() => import("./pages/manager/NotifikasiManager"));


export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense fallback={<div role="status" aria-live="polite">Memuat halaman...</div>}>
          <Routes>
          {/* Rute Utama Home & Auth */}
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Home />} />
          <Route path="/lupa-password" element={<LupaPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/ganti-password" element={<ProtectedRoute><GantiPassword /></ProtectedRoute>} />

          {/* ==================== HALAMAN BERSAMA (BISA DIBUKA SEMUA ROLE) ==================== */}
          <Route
            path="/detail-asesmen"
            element={
              <ProtectedRoute allowedRoles={["sda", "kadiv", "manager"]}>
                <DetailAsesmen />
              </ProtectedRoute>
            }
          />

          {/* ==================== RUTE KHUSUS SDA ==================== */}
          <Route path="/kelola-akun" element={<ProtectedRoute allowedRoles={["sda"]}><KelolaAkun /></ProtectedRoute>} />

          <Route path="/dashboard" element={<ProtectedRoute allowedRoles={["sda"]}><DashboardSda /></ProtectedRoute>} />
          <Route path="/data-karyawan" element={<ProtectedRoute allowedRoles={["sda"]}><DataKaryawan /></ProtectedRoute>} />
          <Route path="/rekrutmen" element={<ProtectedRoute allowedRoles={["sda"]}><PesertaRekrutmen /></ProtectedRoute>} />
          <Route path="/penilaian" element={<ProtectedRoute allowedRoles={["sda"]}><FormPenilaian /></ProtectedRoute>} />
          <Route path="/karyawan-kontrak" element={<ProtectedRoute allowedRoles={["sda"]}><KaryawanKontrak /></ProtectedRoute>} />
          <Route path="/promosi-kadiv" element={<ProtectedRoute allowedRoles={["sda"]}><PromosiSda /></ProtectedRoute>} />
          <Route path="/promosi-manager" element={<ProtectedRoute allowedRoles={["sda"]}><PromosiManager /></ProtectedRoute>} />
          <Route path="/indikator" element={<ProtectedRoute allowedRoles={["sda"]}><IndikatorPenilaian /></ProtectedRoute>} />
          <Route path="/question-bank" element={<ProtectedRoute allowedRoles={["sda"]}><QuestionBankManagement /></ProtectedRoute>} />
          <Route path="/susun-soal" element={<ProtectedRoute allowedRoles={["sda"]}><SusunSoalAsesmen /></ProtectedRoute>} />
          <Route path="/kelola-asesmen/:objek" element={<ProtectedRoute allowedRoles={["sda"]}><KelolaAsesmen /></ProtectedRoute>} />
          <Route path="/formulir-asesmen" element={<ProtectedRoute allowedRoles={["sda"]}><FormulirAsesmen /></ProtectedRoute>} />
          <Route path="/laporan-asesmen" element={<ProtectedRoute allowedRoles={["sda"]}><LaporanAsesmen /></ProtectedRoute>} />
          <Route path="/riwayat-penilaian" element={<ProtectedRoute allowedRoles={["sda"]}><RiwayatPenilaian /></ProtectedRoute>} />
          <Route path="/notifikasi" element={<ProtectedRoute allowedRoles={["sda"]}><NotifikasiSda /></ProtectedRoute>} />
          <Route path="/profil" element={<ProtectedRoute allowedRoles={["sda"]}><ProfilAkunSda /></ProtectedRoute>} />

          {/* ==================== RUTE KHUSUS KADIV ==================== */}
          <Route path="/kadiv/dashboard" element={<ProtectedRoute allowedRoles={["kadiv"]}><DashboardKadiv /></ProtectedRoute>} />
          <Route path="/kadiv/review" element={<ProtectedRoute allowedRoles={["kadiv"]}><ReviewPenilaianKadiv /></ProtectedRoute>} />
          <Route path="/kadiv/laporan" element={<ProtectedRoute allowedRoles={["kadiv"]}><LaporanDivisi /></ProtectedRoute>} />
          <Route path="/kadiv/riwayat" element={<ProtectedRoute allowedRoles={["kadiv"]}><RiwayatReview /></ProtectedRoute>} />
          <Route path="/kadiv/notifikasi" element={<ProtectedRoute allowedRoles={["kadiv"]}><NotifikasiKadiv /></ProtectedRoute>} />
          <Route path="/kadiv/detail-review" element={<ProtectedRoute allowedRoles={["kadiv"]}><DetailReviewKadiv /></ProtectedRoute>} />
          <Route path="/kadiv/profil" element={<ProtectedRoute allowedRoles={["kadiv"]}><ProfilAkunKadiv /></ProtectedRoute>} />

          {/* ==================== RUTE KHUSUS MANAGER ==================== */}
          <Route path="/manager/dashboard" element={<ProtectedRoute allowedRoles={["manager"]}><DashboardManager /></ProtectedRoute>} />
          <Route path="/manager/detail-asesmen" element={<ProtectedRoute allowedRoles={["manager"]}><DetailManager /></ProtectedRoute>} />
          <Route path="/manager/review-approval" element={<ProtectedRoute allowedRoles={["manager"]}><ReviewApprovalManager /></ProtectedRoute>} />
          <Route path="/manager/pengajuan-promosi" element={<ProtectedRoute allowedRoles={["manager"]}><PengajuanPromosiManager /></ProtectedRoute>} />
          <Route path="/manager/laporan-eksekutif" element={<ProtectedRoute allowedRoles={["manager"]}><LaporanEksekutifManager /></ProtectedRoute>} />
          <Route path="/manager/riwayat-arsip" element={<ProtectedRoute allowedRoles={["manager"]}><RiwayatArsipManager /></ProtectedRoute>} />
          <Route path="/manager/notifikasi" element={<ProtectedRoute allowedRoles={["manager"]}><NotifikasiManager /></ProtectedRoute>} />
          <Route path="/manager/profil" element={<ProtectedRoute allowedRoles={["manager"]}><ProfilAkunManager /></ProtectedRoute>} />

          {/* Fallback */}
          <Route path="*" element={<Home />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
}
