import PageTemplate from './PageTemplate';

// 1. Data Karyawan
export function DataKaryawan() {
  return (
    <PageTemplate title="Data Karyawan & Calon Amil" category="Kelola Data" description="Daftar seluruh amil aktif dan calon rekrutmen Lazismu">
      <div style={{ backgroundColor: 'white', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
        <h3 style={{ margin: '0 0 10px 0', fontSize: '14px', color: '#0f172a' }}>Daftar Karyawan Aktif</h3>
        <p style={{ fontSize: '13px', color: '#64748b' }}>Halaman ini berisi database amil terdaftar, status kontrak, dan riwayat posisi jabatan.</p>
      </div>
    </PageTemplate>
  );
}

// 2. Penilaian Rekrutmen
export function PenilaianRekrutmen() {
  return (
    <PageTemplate title="Penilaian Rekrutmen" category="SDA / Penilai" description="Modul evaluasi seleksi calon amil baru">
      <div style={{ backgroundColor: 'white', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
        <h3 style={{ margin: '0 0 10px 0', fontSize: '14px', color: '#0f172a' }}>Daftar Rekrutmen</h3>
        <p style={{ fontSize: '13px', color: '#64748b' }}>Daftar calon amil yang sedang mengikuti tahapan psikotes dan wawancara.</p>
      </div>
    </PageTemplate>
  );
}

// 3. Studi -> Kontrak
export function KaryawanKontrak() {
  return (
    <PageTemplate title="Karyawan Kontrak (Probation)" category="SDA / Penilai" description="Evaluasi amil dalam masa percobaan 3 bulan">
      <div style={{ backgroundColor: 'white', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
        <h3 style={{ margin: '0 0 10px 0', fontSize: '14px', color: '#0f172a' }}>Evaluasi Masa Probation</h3>
        <p style={{ fontSize: '13px', color: '#64748b' }}>Penilaian kinerja berkala sebelum pengangkatan menjadi amil tetap.</p>
      </div>
    </PageTemplate>
  );
}

// 4. Promosi Kadiv
export function PromosiKadiv() {
  return (
    <PageTemplate title="Promosi Kepala Divisi" category="SDA / Penilai" description="Telaah usulan kenaikan jabatan tingkat Kadiv">
      <div style={{ backgroundColor: 'white', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
        <h3 style={{ margin: '0 0 10px 0', fontSize: '14px', color: '#0f172a' }}>Usulan Promosi Jabatan</h3>
        <p style={{ fontSize: '13px', color: '#64748b' }}>Proses rekapitulasi nilai kepemimpinan dan manajerial calon Kadiv.</p>
      </div>
    </PageTemplate>
  );
}

// 5. Indikator Penilaian
export function IndikatorPenilaian() {
  return (
    <PageTemplate title="Indikator Penilaian Kinerja" category="Pengaturan" description="Kriteria dan pembobotan skor penilaian">
      <div style={{ backgroundColor: 'white', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
        <h3 style={{ margin: '0 0 10px 0', fontSize: '14px', color: '#0f172a' }}>Aturan & Bobot Indikator</h3>
        <p style={{ fontSize: '13px', color: '#64748b' }}>Kedisiplinan, Tanggung Jawab, Kerjasama Tim, dan Kualitas Kerja.</p>
      </div>
    </PageTemplate>
  );
}

// 6. Pengajuan Promosi
export function PengajuanPromosi() {
  return (
    <PageTemplate title="Pengajuan Promosi" category="SDA / Penilai" description="Daftar amil yang direkomendasikan untuk promosi">
      <div style={{ backgroundColor: 'white', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
        <h3 style={{ margin: '0 0 10px 0', fontSize: '14px', color: '#0f172a' }}>Status Pengajuan Kenaikan Jabatan</h3>
        <p style={{ fontSize: '13px', color: '#64748b' }}>Menampilkan progres persetujuan dari Kadiv hingga Manager.</p>
      </div>
    </PageTemplate>
  );
}

// 7. Laporan Asesmen
export function LaporanAsesmen() {
  return (
    <PageTemplate title="Laporan Asesmen" category="Laporan" description="Rekapitulasi laporan hasil evaluasi kinerja tahunan">
      <div style={{ backgroundColor: 'white', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
        <h3 style={{ margin: '0 0 10px 0', fontSize: '14px', color: '#0f172a' }}>Unduh Rekap Laporan</h3>
        <p style={{ fontSize: '13px', color: '#64748b' }}>Cetak laporan asesmen amil dalam format PDF dan Excel.</p>
      </div>
    </PageTemplate>
  );
}

// 8. Riwayat Penilaian
export function RiwayatPenilaian() {
  return (
    <PageTemplate title="Riwayat Penilaian" category="Arsip" description="Arsip historis penilaian kinerja amil">
      <div style={{ backgroundColor: 'white', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
        <h3 style={{ margin: '0 0 10px 0', fontSize: '14px', color: '#0f172a' }}>Arsip Tahun Sebelumnya</h3>
        <p style={{ fontSize: '13px', color: '#64748b' }}>Riwayat asesmen ditampilkan berdasarkan data yang tersedia dari server.</p>
      </div>
    </PageTemplate>
  );
}

// 9. Notifikasi
export function Notifikasi() {
  return (
    <PageTemplate title="Pemberitahuan & Notifikasi" category="Pesan" description="Pemberitahuan aktivitas persetujuan dan revisi asesmen">
      <div style={{ backgroundColor: 'white', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
        <div style={{ padding: '12px', backgroundColor: '#fff3cd', color: '#856404', borderRadius: '8px', fontSize: '13px', fontWeight: 'bold' }}>
          Notifikasi revisi dari server akan ditampilkan di halaman ini.
        </div>
      </div>
    </PageTemplate>
  );
}