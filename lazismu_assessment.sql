-- --------------------------------------------------------
-- Host:                         127.0.0.1
-- Server version:               8.4.3 - MySQL Community Server - GPL
-- Server OS:                    Win64
-- HeidiSQL Version:             12.8.0.6908
-- --------------------------------------------------------

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET NAMES utf8 */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;


-- Dumping database structure for lazismu_assessment
CREATE DATABASE IF NOT EXISTS `lazismu_assessment` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci */ /*!80016 DEFAULT ENCRYPTION='N' */;
USE `lazismu_assessment`;

-- Dumping structure for table lazismu_assessment.assessments
CREATE TABLE IF NOT EXISTS `assessments` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `assessment_code` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `employee_id` bigint unsigned NOT NULL,
  `assessment_type_id` bigint unsigned NOT NULL,
  `assessment_period_id` bigint unsigned DEFAULT NULL,
  `status` enum('DRAFT','DIAJUKAN','REVIEW_KADIV','REVIEW_MANAGER','PERLU_REVISI','DISETUJUI','DITOLAK','SELESAI') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'DRAFT',
  `created_by` bigint unsigned NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `submitted_at` timestamp NULL DEFAULT NULL,
  `completed_at` timestamp NULL DEFAULT NULL,
  `total_score` decimal(10,2) DEFAULT '0.00',
  `average_score` decimal(10,2) DEFAULT '0.00',
  `score_percentage` decimal(10,2) DEFAULT '0.00',
  `final_result` text COLLATE utf8mb4_unicode_ci,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `assessment_code` (`assessment_code`),
  KEY `employee_id` (`employee_id`),
  KEY `assessment_type_id` (`assessment_type_id`),
  KEY `assessment_period_id` (`assessment_period_id`),
  KEY `created_by` (`created_by`),
  CONSTRAINT `assessments_ibfk_1` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `assessments_ibfk_2` FOREIGN KEY (`assessment_type_id`) REFERENCES `assessment_types` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `assessments_ibfk_3` FOREIGN KEY (`assessment_period_id`) REFERENCES `assessment_periods` (`id`) ON DELETE SET NULL,
  CONSTRAINT `assessments_ibfk_4` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dumping data for table lazismu_assessment.assessments: ~4 rows (approximately)
INSERT INTO `assessments` (`id`, `assessment_code`, `employee_id`, `assessment_type_id`, `assessment_period_id`, `status`, `created_by`, `created_at`, `submitted_at`, `completed_at`, `total_score`, `average_score`, `score_percentage`, `final_result`, `updated_at`) VALUES
	(1, 'ASM-2026-001', 1, 1, 1, 'REVIEW_KADIV', 1, '2026-01-20 02:00:00', '2026-01-22 07:30:00', NULL, 33.00, 8.25, 82.50, 'Menunggu review dari Kepala Divisi', '2026-10-01 04:03:15'),
	(2, 'ASM-2026-002', 3, 2, 2, 'REVIEW_MANAGER', 1, '2026-01-05 02:00:00', '2026-01-07 03:00:00', NULL, 43.00, 8.60, 86.00, 'Menunggu persetujuan Manager Eksekutif', '2026-10-01 04:03:15'),
	(3, 'ASM-2026-003', 5, 3, 3, 'DISETUJUI', 1, '2025-12-15 02:00:00', '2025-12-18 03:00:00', '2025-12-28 10:00:00', 45.00, 9.00, 90.00, 'Resmi Diangkat Menjadi Kepala Divisi (SK Terbit)', '2026-10-01 04:03:15'),
	(4, 'ASM-2026-004', 2, 1, 1, 'PERLU_REVISI', 1, '2026-01-22 02:00:00', '2026-01-23 03:00:00', NULL, 30.00, 7.50, 75.00, 'Menunggu revisi kelengkapan dokumen dari SDA', '2026-10-01 04:03:15');

-- Dumping structure for table lazismu_assessment.assessment_attendance
CREATE TABLE IF NOT EXISTS `assessment_attendance` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `assessment_id` bigint unsigned NOT NULL,
  `period_name` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `work_days` int DEFAULT '0',
  `present` int DEFAULT '0',
  `permit` int DEFAULT '0',
  `sick` int DEFAULT '0',
  `leave_days` int DEFAULT '0',
  `alpha` int DEFAULT '0',
  `late` int DEFAULT '0',
  `attendance_percentage` decimal(5,2) DEFAULT '0.00',
  `notes` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_assessment_attendance` (`assessment_id`),
  CONSTRAINT `assessment_attendance_ibfk_1` FOREIGN KEY (`assessment_id`) REFERENCES `assessments` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dumping data for table lazismu_assessment.assessment_attendance: ~4 rows (approximately)
INSERT INTO `assessment_attendance` (`id`, `assessment_id`, `period_name`, `work_days`, `present`, `permit`, `sick`, `leave_days`, `alpha`, `late`, `attendance_percentage`, `notes`, `created_at`, `updated_at`) VALUES
	(1, 1, 'Januari 2026 (Tahap Magang/Uji Coba)', 25, 24, 1, 0, 0, 0, 0, 96.00, 'Kehadiran sangat baik.', '2026-10-01 04:04:34', '2026-10-01 04:04:34'),
	(2, 2, 'Oktober - Desember 2025', 66, 64, 2, 0, 0, 0, 1, 97.00, 'Satu kali keterlambatan.', '2026-10-01 04:04:34', '2026-10-01 04:04:34'),
	(3, 3, 'Januari - Desember 2025 (1 Tahun Penuh)', 260, 254, 3, 1, 2, 0, 1, 97.70, 'Rekam kehadiran sangat baik.', '2026-10-01 04:04:34', '2026-10-01 04:04:34'),
	(4, 4, 'Januari 2026 (Tahap Wawancara & Tes)', 10, 9, 0, 1, 0, 0, 0, 90.00, 'Satu hari sakit.', '2026-10-01 04:04:34', '2026-10-01 04:04:34');

-- Dumping structure for table lazismu_assessment.assessment_files
CREATE TABLE IF NOT EXISTS `assessment_files` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `assessment_id` bigint unsigned NOT NULL,
  `original_name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `stored_name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `file_path` varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL,
  `mime_type` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `file_size` bigint unsigned DEFAULT NULL,
  `uploaded_by` bigint unsigned NOT NULL,
  `uploaded_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `assessment_id` (`assessment_id`),
  KEY `uploaded_by` (`uploaded_by`),
  CONSTRAINT `assessment_files_ibfk_1` FOREIGN KEY (`assessment_id`) REFERENCES `assessments` (`id`) ON DELETE CASCADE,
  CONSTRAINT `assessment_files_ibfk_2` FOREIGN KEY (`uploaded_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dumping data for table lazismu_assessment.assessment_files: ~5 rows (approximately)
INSERT INTO `assessment_files` (`id`, `assessment_id`, `original_name`, `stored_name`, `file_path`, `mime_type`, `file_size`, `uploaded_by`, `uploaded_at`) VALUES
	(1, 1, 'Berkas_CV_Iqbal_Pratama.pdf', 'ASM-2026-001_cv_iqbal_pratama.pdf', 'storage/assessments/ASM-2026-001/ASM-2026-001_cv_iqbal_pratama.pdf', 'application/pdf', 1468006, 1, '2026-01-20 03:00:00'),
	(2, 1, 'Hasil_Psikotes_DISC_Kreaplin.pdf', 'ASM-2026-001_psikotes_disc_kreaplin.pdf', 'storage/assessments/ASM-2026-001/ASM-2026-001_psikotes_disc_kreaplin.pdf', 'application/pdf', 2202009, 1, '2026-01-21 03:00:00'),
	(3, 2, 'Laporan_Evaluasi_Probation_3Bulan.pdf', 'ASM-2026-002_evaluasi_probation.pdf', 'storage/assessments/ASM-2026-002/ASM-2026-002_evaluasi_probation.pdf', 'application/pdf', 3355443, 1, '2026-01-05 04:00:00'),
	(4, 3, 'Proposal_Visi_Misi_Kadiv_BudiSantoso.pdf', 'ASM-2026-003_proposal_visi_misi_budi.pdf', 'storage/assessments/ASM-2026-003/ASM-2026-003_proposal_visi_misi_budi.pdf', 'application/pdf', 5033165, 1, '2025-12-15 04:00:00'),
	(5, 4, 'Portofolio_Desain_Siti_Aisyah.pdf', 'ASM-2026-004_portofolio_siti_aisyah.pdf', 'storage/assessments/ASM-2026-004/ASM-2026-004_portofolio_siti_aisyah.pdf', 'application/pdf', 8912896, 1, '2026-01-22 04:00:00');

-- Dumping structure for table lazismu_assessment.assessment_histories
CREATE TABLE IF NOT EXISTS `assessment_histories` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `assessment_id` bigint unsigned NOT NULL,
  `old_status` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `new_status` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `action` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `performed_by` bigint unsigned NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `assessment_id` (`assessment_id`),
  KEY `performed_by` (`performed_by`),
  CONSTRAINT `assessment_histories_ibfk_1` FOREIGN KEY (`assessment_id`) REFERENCES `assessments` (`id`) ON DELETE CASCADE,
  CONSTRAINT `assessment_histories_ibfk_2` FOREIGN KEY (`performed_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB AUTO_INCREMENT=17 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dumping data for table lazismu_assessment.assessment_histories: ~16 rows (approximately)
INSERT INTO `assessment_histories` (`id`, `assessment_id`, `old_status`, `new_status`, `action`, `description`, `performed_by`, `created_at`) VALUES
	(1, 1, NULL, 'DRAFT', 'CREATE', 'Asesmen rekrutmen Muhammad Iqbal Pratama dibuat oleh SDA.', 1, '2026-01-20 02:00:00'),
	(2, 1, 'DRAFT', 'DIAJUKAN', 'SUBMIT', 'Asesmen diajukan untuk proses review Kepala Divisi.', 1, '2026-01-22 07:30:00'),
	(3, 1, 'DIAJUKAN', 'REVIEW_KADIV', 'FORWARDED', 'Asesmen masuk antrean review Kepala Divisi.', 1, '2026-01-22 07:31:00'),
	(4, 2, NULL, 'DRAFT', 'CREATE', 'Asesmen studi ke kontrak Rian Hidayat dibuat oleh SDA.', 1, '2026-01-05 02:00:00'),
	(5, 2, 'DRAFT', 'DIAJUKAN', 'SUBMIT', 'Asesmen diajukan oleh SDA.', 1, '2026-01-07 03:00:00'),
	(6, 2, 'DIAJUKAN', 'REVIEW_KADIV', 'REVIEW', 'Asesmen masuk proses review Kepala Divisi.', 1, '2026-01-07 03:01:00'),
	(7, 2, 'REVIEW_KADIV', 'REVIEW_MANAGER', 'APPROVE_KADIV', 'Kadiv menyetujui asesmen dan meneruskannya ke Manager Eksekutif.', 2, '2026-01-10 09:00:00'),
	(8, 3, NULL, 'DRAFT', 'CREATE', 'Asesmen promosi Budi Santoso dibuat oleh SDA.', 1, '2025-12-15 02:00:00'),
	(9, 3, 'DRAFT', 'DIAJUKAN', 'SUBMIT', 'Asesmen diajukan oleh SDA.', 1, '2025-12-18 03:00:00'),
	(10, 3, 'DIAJUKAN', 'REVIEW_KADIV', 'REVIEW', 'Asesmen masuk proses review Kepala Divisi.', 1, '2025-12-18 03:01:00'),
	(11, 3, 'REVIEW_KADIV', 'REVIEW_MANAGER', 'APPROVE_KADIV', 'Kadiv menyetujui promosi dan meneruskannya ke Manager Eksekutif.', 2, '2025-12-20 03:00:00'),
	(12, 3, 'REVIEW_MANAGER', 'DISETUJUI', 'APPROVE_MANAGER', 'Manager Eksekutif menyetujui pengangkatan.', 3, '2025-12-28 10:00:00'),
	(13, 4, NULL, 'DRAFT', 'CREATE', 'Asesmen rekrutmen Siti Nur Aisyah dibuat oleh SDA.', 1, '2026-01-22 02:00:00'),
	(14, 4, 'DRAFT', 'DIAJUKAN', 'SUBMIT', 'Asesmen diajukan oleh SDA.', 1, '2026-01-23 03:00:00'),
	(15, 4, 'DIAJUKAN', 'REVIEW_KADIV', 'REVIEW', 'Asesmen masuk proses review Kepala Divisi.', 1, '2026-01-23 03:01:00'),
	(16, 4, 'REVIEW_KADIV', 'PERLU_REVISI', 'REQUEST_REVISION', 'Kadiv meminta kelengkapan sertifikat dan klarifikasi penugasan luar kota.', 2, '2026-01-25 04:20:00');

-- Dumping structure for table lazismu_assessment.assessment_interviews
CREATE TABLE IF NOT EXISTS `assessment_interviews` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `assessment_id` bigint unsigned NOT NULL,
  `commitment` text COLLATE utf8mb4_unicode_ci,
  `self_description` text COLLATE utf8mb4_unicode_ci,
  `achievements` text COLLATE utf8mb4_unicode_ci,
  `problem_solving` text COLLATE utf8mb4_unicode_ci,
  `family_relations` text COLLATE utf8mb4_unicode_ci,
  `teamwork` text COLLATE utf8mb4_unicode_ci,
  `positive_traits` text COLLATE utf8mb4_unicode_ci,
  `negative_traits` text COLLATE utf8mb4_unicode_ci,
  `work_initiative` text COLLATE utf8mb4_unicode_ci,
  `aik_knowledge` text COLLATE utf8mb4_unicode_ci,
  `zakat_institutions` text COLLATE utf8mb4_unicode_ci,
  `philanthropy_knowledge` text COLLATE utf8mb4_unicode_ci,
  `lazismu_knowledge` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_assessment_interview` (`assessment_id`),
  CONSTRAINT `assessment_interviews_ibfk_1` FOREIGN KEY (`assessment_id`) REFERENCES `assessments` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dumping data for table lazismu_assessment.assessment_interviews: ~4 rows (approximately)
INSERT INTO `assessment_interviews` (`id`, `assessment_id`, `commitment`, `self_description`, `achievements`, `problem_solving`, `family_relations`, `teamwork`, `positive_traits`, `negative_traits`, `work_initiative`, `aik_knowledge`, `zakat_institutions`, `philanthropy_knowledge`, `lazismu_knowledge`, `created_at`, `updated_at`) VALUES
	(1, 1, 'Sangat berkomitmen dan bersedia bertugas di akhir pekan saat event aksi kemanusiaan berlangsung.', 'Pribadi yang energik, menyukai tantangan baru, komunikatif, dan senang berinteraksi dengan muzakki.', 'Ketua IMM Komisariat dan inisiator gerakan sedekah subuh mahasiswa bernilai Rp 50jt.', 'Mengedepankan dialog tabayyun dan data objektif saat menyelesaikan selisih pelaporan.', 'Hubungan harmonis, mendapat restu penuh dari kedua orang tua untuk berkarir di filantropi Islam.', 'Mampu memimpin kelompok kerja kecil dan cepat menyesuaikan gaya kerja rekan amil lainnya.', 'Jujur, teliti, ramah, dan tanggap teknologi informasi.', 'Kadang terlalu perfeksionis saat mendesain proposal kegiatan kemitraan.', 'Mengusulkan penggunaan QRIS interaktif booth Lazismu di pusat perbelanjaan lokal.', 'Memahami dasar fiqih zakat dan prinsip 8 asnaf serta manhaj tarjih Muhammadiyah.', 'Mengenal UU Zakat No. 23/2011 dan regulasi BAZNAS serta peran LAZ terdaftar.', 'Menguasai konsep Sustainable Development Goals (SDGs) yang selaras program Lazismu.', 'Mengetahui pilar program Lazismu: Pendidikan, Kesehatan, Ekonomi, Dakwah, Kemanusiaan, Lingkungan.', '2026-10-01 04:05:55', '2026-10-01 04:05:55'),
	(2, 2, 'Sangat setia terhadap pembukuan PSAK 109 Zakat dan akuntabilitas audit WTP.', 'Cermat, tenang, menyukai kerapian neraca dan buku besar amil.', 'Menyelesaikan rekonsiliasi kas bank 12 cabang tepat waktu tanpa selisih.', 'Menyusun template otomatis rekonsiliasi perbankan syariah via Excel makro.', 'Keluarga harmonis dan mendukung penuh jam kerja saat tutup buku tahunan.', 'Koordinasi harmonis dengan tim program penyaluran dan audit internal.', 'Integritas finansial tidak diragukan, amanah, dan berakhlak mulia.', 'Perlu peningkatan dalam presentasi visual laporan keuangan ke dewan pengawas.', 'Membuat dashboard monitoring pengeluaran hak amil dan operasional.', 'Hafal doa-doa harian dan aktif sholat berjamaah di kantor.', 'Sangat paham pembagian hak amil 1/8 dan batasan operasional.', 'Paham siklus pertanggungjawaban dana publik.', 'Menguasai struktur pelaporan sistem SIM-ZISKA Lazismu.', '2026-10-01 04:05:55', '2026-10-01 04:05:55'),
	(3, 3, 'Telah mengabdi selama hampir 3 tahun dengan rekam jejak tanpa cela.', 'Pemimpin lapangan yang solutif, tenang di bawah tekanan krisis bencana.', 'Memimpin satgas respon bencana gempa & banjir dengan total penyaluran > Rp 4 Miliar tepat sasaran.', 'Membangun jejaring relawan Muhammadiyah Disaster Management Center (MDMC) terpadu.', 'Sangat mendukung kegiatan sosial kemanusiaan persyarikatan.', 'Dicintai bawahan dan dihormati oleh pimpinan daerah.', 'Mampu mengambil keputusan cepat saat tanggap darurat, berintegritas tinggi.', 'Cenderung mendahulukan kerja lapangan dibanding administrasi pelaporan kantor.', 'Menginisiasi Program Lumbung Pangan Mustahik berbasis ranting Muhammadiyah.', 'Aktif sebagai mubaligh dan instruktur Darul Arqam amil.', 'Sangat menguasai standar distribusi zakat nasional BAZNAS dan Lazismu Pusat.', 'Mampu menyusun Indeks Pendayagunaan Zakat berbasis dampak.', 'Sangat menguasai pedoman organisasi dan tata kelola amil Lazismu.', '2026-10-01 04:05:55', '2026-10-01 04:05:55'),
	(4, 4, 'Bersedia bekerja full time dan mengelola media sosial lembaga.', 'Kreatif, suka membuat konten video dakwah dan infografis zakat.', 'Juara 2 lomba video pendek kemanusiaan tingkat nasional.', 'Mampu menangani komplain netizen dengan bahasa santun.', 'Tinggal bersama orang tua di Yogyakarta.', 'Terbiasa bekerja dengan tim kreatif multimedia.', 'Mahir Adobe Premiere, Photoshop, dan Copywriting dakwah.', 'Perlu pendalaman lebih lanjut tentang fiqih zakat praktis.', 'Menyusun rencana konten edukasi zakat profesi di TikTok/Reels.', 'Memahami dasar AIK namun perlu penguatan sejarah filantropi Muhammadiyah.', 'Paham dasar amil zakat.', 'Mengikuti perkembangan tren crowdfunding.', 'Familiar dengan program Indonesia Terang dan Beasiswa Sang Surya.', '2026-10-01 04:05:55', '2026-10-01 04:05:55');

-- Dumping structure for table lazismu_assessment.assessment_periods
CREATE TABLE IF NOT EXISTS `assessment_periods` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `start_date` date DEFAULT NULL,
  `end_date` date DEFAULT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `is_active` tinyint(1) DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dumping data for table lazismu_assessment.assessment_periods: ~3 rows (approximately)
INSERT INTO `assessment_periods` (`id`, `name`, `start_date`, `end_date`, `description`, `is_active`, `created_at`) VALUES
	(1, 'Gelombang I - Januari 2026', '2026-01-01', '2026-01-31', 'Periode rekrutmen gelombang I tahun 2026.', 1, '2026-10-01 04:01:43'),
	(2, 'Oktober - Desember 2025 (Probation 3 Bulan)', '2025-10-01', '2025-12-31', 'Evaluasi masa studi/probation tiga bulan.', 1, '2026-10-01 04:01:43'),
	(3, 'Tahun Evaluasi 2025/2026', '2025-01-01', '2025-12-31', 'Evaluasi kinerja tahunan untuk kandidat promosi.', 1, '2026-10-01 04:01:43');

-- Dumping structure for table lazismu_assessment.assessment_reviews
CREATE TABLE IF NOT EXISTS `assessment_reviews` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `assessment_id` bigint unsigned NOT NULL,
  `reviewer_id` bigint unsigned NOT NULL,
  `reviewer_role` enum('kadiv','manager') COLLATE utf8mb4_unicode_ci NOT NULL,
  `action` enum('APPROVE','REVISION','REJECT') COLLATE utf8mb4_unicode_ci NOT NULL,
  `comments` text COLLATE utf8mb4_unicode_ci,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `reviewed_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `assessment_id` (`assessment_id`),
  KEY `reviewer_id` (`reviewer_id`),
  CONSTRAINT `assessment_reviews_ibfk_1` FOREIGN KEY (`assessment_id`) REFERENCES `assessments` (`id`) ON DELETE CASCADE,
  CONSTRAINT `assessment_reviews_ibfk_2` FOREIGN KEY (`reviewer_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dumping data for table lazismu_assessment.assessment_reviews: ~4 rows (approximately)
INSERT INTO `assessment_reviews` (`id`, `assessment_id`, `reviewer_id`, `reviewer_role`, `action`, `comments`, `notes`, `reviewed_at`) VALUES
	(1, 2, 2, 'kadiv', 'APPROVE', 'Sangat setuju dengan catatan SDA. Hasil audit buku pembantu sangat rapi dan akurat.', 'Direkomendasikan langsung untuk approval Manager Eksekutif agar kontrak diterbitkan.', '2026-01-10 09:00:00'),
	(2, 3, 2, 'kadiv', 'APPROVE', 'Saya sangat merekomendasikan Saudara Budi Santoso untuk meneruskan estafet kepemimpinan Divisi Pendistribusian.', 'Rekomendasi A - Sangat Layak Promosi.', '2025-12-20 03:00:00'),
	(3, 3, 3, 'manager', 'APPROVE', NULL, 'Direksi Eksekutif menyetujui pengangkatan Saudara Budi Santoso sebagai Kepala Divisi Pendistribusian & Pendayagunaan terhitung SK 1 Januari 2026.', '2025-12-28 10:00:00'),
	(4, 4, 2, 'kadiv', 'REVISION', 'Mohon lengkapi lampiran sertifikat keahlian multimedia dan klarifikasi komitmen penugasan liputan luar kota.', 'Dikembalikan ke SDA untuk kelengkapan berkas.', '2026-01-25 04:20:00');

-- Dumping structure for table lazismu_assessment.assessment_scores
CREATE TABLE IF NOT EXISTS `assessment_scores` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `assessment_id` bigint unsigned NOT NULL,
  `indicator_id` bigint unsigned NOT NULL,
  `score` decimal(5,2) NOT NULL,
  `weighted_score` decimal(10,2) DEFAULT NULL,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `scored_by` bigint unsigned NOT NULL,
  `scored_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_assessment_indicator` (`assessment_id`,`indicator_id`),
  KEY `indicator_id` (`indicator_id`),
  KEY `scored_by` (`scored_by`),
  CONSTRAINT `assessment_scores_ibfk_1` FOREIGN KEY (`assessment_id`) REFERENCES `assessments` (`id`) ON DELETE CASCADE,
  CONSTRAINT `assessment_scores_ibfk_2` FOREIGN KEY (`indicator_id`) REFERENCES `indicators` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `assessment_scores_ibfk_3` FOREIGN KEY (`scored_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB AUTO_INCREMENT=19 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dumping data for table lazismu_assessment.assessment_scores: ~18 rows (approximately)
INSERT INTO `assessment_scores` (`id`, `assessment_id`, `indicator_id`, `score`, `weighted_score`, `notes`, `scored_by`, `scored_at`) VALUES
	(1, 1, 1, 9.00, 22.50, 'Komitmen sangat baik.', 1, '2026-01-20 02:30:00'),
	(2, 1, 2, 8.00, 20.00, 'Loyalitas baik.', 1, '2026-01-20 02:35:00'),
	(3, 1, 3, 8.00, 20.00, 'Empati baik.', 1, '2026-01-20 02:40:00'),
	(4, 1, 4, 8.00, 20.00, 'Inisiatif baik.', 1, '2026-01-20 02:45:00'),
	(5, 2, 5, 9.00, 18.00, 'Disiplin dan integritas sangat baik.', 1, '2026-01-05 03:00:00'),
	(6, 2, 6, 9.00, 22.50, 'Kualitas dan ketepatan sangat baik.', 1, '2026-01-05 03:05:00'),
	(7, 2, 7, 8.00, 16.00, 'Kerja sama baik.', 1, '2026-01-05 03:10:00'),
	(8, 2, 8, 9.00, 18.00, 'Pemahaman AIK dan ZISKA sangat baik.', 1, '2026-01-05 03:15:00'),
	(9, 2, 9, 8.00, 12.00, 'Adaptasi baik.', 1, '2026-01-05 03:20:00'),
	(10, 3, 10, 9.00, 22.50, 'Kepemimpinan strategis sangat baik.', 1, '2025-12-15 03:00:00'),
	(11, 3, 11, 9.00, 18.00, 'Visi inovasi sangat baik.', 1, '2025-12-15 03:05:00'),
	(12, 3, 12, 8.00, 16.00, 'Manajemen risiko baik.', 1, '2025-12-15 03:10:00'),
	(13, 3, 13, 10.00, 20.00, 'Integritas dan keteladanan sangat tinggi.', 1, '2025-12-15 03:15:00'),
	(14, 3, 14, 9.00, 13.50, 'Networking dan diplomasi sangat baik.', 1, '2025-12-15 03:20:00'),
	(15, 4, 1, 8.00, 20.00, 'Komitmen baik.', 1, '2026-01-22 03:00:00'),
	(16, 4, 2, 7.00, 17.50, 'Loyalitas cukup baik.', 1, '2026-01-22 03:05:00'),
	(17, 4, 3, 8.00, 20.00, 'Empati baik.', 1, '2026-01-22 03:10:00'),
	(18, 4, 4, 7.00, 17.50, 'Inisiatif cukup baik.', 1, '2026-01-22 03:15:00');

-- Dumping structure for table lazismu_assessment.assessment_tests
CREATE TABLE IF NOT EXISTS `assessment_tests` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `assessment_id` bigint unsigned NOT NULL,
  `disc_result` text COLLATE utf8mb4_unicode_ci,
  `kreaplin_result` text COLLATE utf8mb4_unicode_ci,
  `aik_result` text COLLATE utf8mb4_unicode_ci,
  `cognitive_result` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_assessment_test` (`assessment_id`),
  CONSTRAINT `assessment_tests_ibfk_1` FOREIGN KEY (`assessment_id`) REFERENCES `assessments` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dumping data for table lazismu_assessment.assessment_tests: ~4 rows (approximately)
INSERT INTO `assessment_tests` (`id`, `assessment_id`, `disc_result`, `kreaplin_result`, `aik_result`, `cognitive_result`, `created_at`, `updated_at`) VALUES
	(1, 1, 'Dominance - Influence (High Drive & Persuasive)', 'Kestabilan Tinggi, Ketelitian 92%, Daya Tahan Prima (Grafik Naik)', 'Nilai 88 (Sangat Baik - Lulus Tes Baca Al-Quran & HPT)', 'Nilai 85 (Logika Analitis Kuat, Pemecahan Numerik Baik)', '2026-10-01 04:15:13', '2026-10-01 04:15:13'),
	(2, 2, 'Conscientiousness - Steadiness (Detail-oriented, Loyal)', 'Kecepatan konsisten, sangat teliti (error rate < 1%)', 'Nilai 90 (Sangat Memuaskan)', 'Nilai 88 (Analisis Akuntansi & Logika Neraca)', '2026-10-01 04:15:13', '2026-10-01 04:15:13'),
	(3, 3, 'Dominance - Conscientiousness (Leader, Decisive, High Standard)', 'Kategori Luar Biasa (Ketahanan mental dan fokus jangka panjang)', 'Nilai 95 (Istimewa - Hafidz Juz Amma & Faham Matan Keyakinan Cita-Cita Hidup Muhammadiyah)', 'Nilai 91 (Strategi Organisasi & Manajerial Tingkat Tinggi)', '2026-10-01 04:15:13', '2026-10-01 04:15:13'),
	(4, 4, 'Influence - High Creativity', 'Cukup Baik (Ketelitian 80%)', 'Nilai 78 (Cukup - Perlu pembinaan lanjutan)', 'Nilai 82 (Kreatif & Logis)', '2026-10-01 04:15:13', '2026-10-01 04:15:13');

-- Dumping structure for table lazismu_assessment.assessment_types
CREATE TABLE IF NOT EXISTS `assessment_types` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `is_active` tinyint(1) DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dumping data for table lazismu_assessment.assessment_types: ~3 rows (approximately)
INSERT INTO `assessment_types` (`id`, `code`, `name`, `description`, `is_active`, `created_at`) VALUES
	(1, 'REKRUTMEN', 'Rekrutmen', 'Asesmen untuk calon karyawan baru', 1, '2026-10-01 02:26:53'),
	(2, 'STUDI_KONTRAK', 'Studi → Kontrak', 'Evaluasi masa studi/probation sebelum pengangkatan karyawan kontrak', 1, '2026-10-01 02:26:53'),
	(3, 'PROMOSI_KADIV', 'Promosi Kepala Divisi', 'Asesmen kandidat untuk promosi menjadi Kepala Divisi', 1, '2026-10-01 02:26:53');

-- Dumping structure for table lazismu_assessment.audit_logs
CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned DEFAULT NULL,
  `action` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `table_name` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `record_id` bigint unsigned DEFAULT NULL,
  `old_data` json DEFAULT NULL,
  `new_data` json DEFAULT NULL,
  `ip_address` varchar(45) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `user_agent` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `user_id` (`user_id`),
  CONSTRAINT `audit_logs_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dumping data for table lazismu_assessment.audit_logs: ~6 rows (approximately)
INSERT INTO `audit_logs` (`id`, `user_id`, `action`, `table_name`, `record_id`, `old_data`, `new_data`, `ip_address`, `user_agent`, `created_at`) VALUES
	(1, 1, 'CREATE', 'assessments', 1, NULL, '{"status": "DRAFT", "employee_id": 1, "assessment_code": "ASM-2026-001"}', '127.0.0.1', 'Laragon Localhost', '2026-01-20 02:00:00'),
	(2, 1, 'SUBMIT', 'assessments', 1, '{"status": "DRAFT"}', '{"status": "DIAJUKAN"}', '127.0.0.1', 'Laragon Localhost', '2026-01-22 07:30:00'),
	(3, 2, 'APPROVE', 'assessments', 2, '{"status": "REVIEW_KADIV"}', '{"status": "REVIEW_MANAGER"}', '127.0.0.1', 'Laragon Localhost', '2026-01-10 09:00:00'),
	(4, 2, 'REVISION', 'assessments', 4, '{"status": "REVIEW_KADIV"}', '{"status": "PERLU_REVISI"}', '127.0.0.1', 'Laragon Localhost', '2026-01-25 04:20:00'),
	(5, 3, 'APPROVE', 'assessments', 3, '{"status": "REVIEW_MANAGER"}', '{"status": "DISETUJUI"}', '127.0.0.1', 'Laragon Localhost', '2025-12-28 10:00:00'),
	(6, 3, 'PROMOTION_APPROVED', 'promotion_details', 1, '{"status": "REVIEW_MANAGER"}', '{"status": "DISETUJUI", "effective_date": "2026-01-01"}', '127.0.0.1', 'Laragon Localhost', '2025-12-28 10:00:00');

-- Dumping structure for table lazismu_assessment.divisions
CREATE TABLE IF NOT EXISTS `divisions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `is_active` tinyint(1) DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dumping data for table lazismu_assessment.divisions: ~7 rows (approximately)
INSERT INTO `divisions` (`id`, `code`, `name`, `description`, `is_active`, `created_at`, `updated_at`) VALUES
	(1, 'SDA', 'Sumber Daya Amil (SDA)', 'Pengelolaan sumber daya amil dan proses asesmen karyawan', 1, '2026-10-01 02:24:03', '2026-10-01 03:56:33'),
	(2, 'PK', 'Penghimpunan & Kemitraan', 'Penghimpunan dana dan pengelolaan kemitraan', 1, '2026-10-01 02:24:03', '2026-10-01 03:57:01'),
	(3, 'PP', 'Pendistribusian & Pendayagunaan', 'Pendistribusian dan pendayagunaan dana zakat, infak, dan sedekah', 1, '2026-10-01 02:24:03', '2026-10-01 03:57:13'),
	(4, 'KK', 'Keuangan & Kepatuhan Syariah', 'Pengelolaan keuangan dan kepatuhan syariah', 1, '2026-10-01 02:24:03', '2026-10-01 03:57:26'),
	(5, 'MDF', 'Media & Digital Fundraising', 'Media, komunikasi publik, dan digital fundraising', 1, '2026-10-01 02:24:03', '2026-10-01 03:57:41'),
	(6, 'SO', 'Sekretariat & Operasional Umum', 'Sekretariat dan operasional umum lembaga', 1, '2026-10-01 02:24:03', '2026-10-01 03:57:53'),
	(7, 'DE', 'Direksi Eksekutif', 'Direksi dan pengelolaan eksekutif', 1, '2026-10-01 02:24:03', '2026-10-01 03:58:05');

-- Dumping structure for table lazismu_assessment.employees
CREATE TABLE IF NOT EXISTS `employees` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `employee_code` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `position` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `division_id` bigint unsigned NOT NULL,
  `status` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `start_date` date DEFAULT NULL,
  `phone` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `education` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `gender` enum('Laki-laki','Perempuan') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `created_by` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `employee_code` (`employee_code`),
  KEY `fk_employee_division` (`division_id`),
  KEY `fk_employee_creator` (`created_by`),
  CONSTRAINT `fk_employee_creator` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_employee_division` FOREIGN KEY (`division_id`) REFERENCES `divisions` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dumping data for table lazismu_assessment.employees: ~6 rows (approximately)
INSERT INTO `employees` (`id`, `employee_code`, `name`, `position`, `division_id`, `status`, `start_date`, `phone`, `email`, `education`, `gender`, `notes`, `created_by`, `created_at`, `updated_at`) VALUES
	(1, 'KRY-2026-0001', 'Muhammad Iqbal Pratama', 'Staf Penghimpunan Retail', 2, 'Calon Karyawan', '2026-01-10', '0812-3456-7890', 'm.iqbal@lazismu.org', 'S1 Manajemen Zakat - UIN Sunan Kalijaga', 'Laki-laki', 'Kandidat rekrutmen gelombang I tahun 2026, aktif berorganisasi di Ikatan Mahasiswa Muhammadiyah.', 1, '2026-10-01 03:59:19', '2026-10-01 03:59:19'),
	(2, 'KRY-2026-0002', 'Siti Nur Aisyah, S.Kom', 'Staf Media & Komunikasi Publik', 5, 'Calon Karyawan', '2026-01-15', '0813-9876-5432', 'siti.aisyah@lazismu.org', 'S1 Ilmu Komunikasi - Univ. Muhammadiyah Yogyakarta', 'Perempuan', 'Kandidat rekrutmen bidang media visual dan sosial media amil.', 1, '2026-10-01 03:59:19', '2026-10-01 03:59:19'),
	(3, 'KRY-2026-0003', 'Rian Hidayat, S.E', 'Staf Akuntansi & Keuangan', 4, 'Karyawan Studi', '2025-10-01', '0821-4567-8901', 'rian.hidayat@lazismu.org', 'S1 Akuntansi - Univ. Ahmad Dahlan', 'Laki-laki', 'Masa studi/probation 3 bulan berakhir, sedang diajukan untuk pengangkatan karyawan kontrak.', 1, '2026-10-01 03:59:19', '2026-10-01 03:59:19'),
	(4, 'KRY-2026-0004', 'Anisa Rahmawati, S.Sos', 'Staf Program Pemberdayaan', 3, 'Karyawan Kontrak', '2025-03-01', '0857-1234-5678', 'anisa.rahma@lazismu.org', 'S1 Pengembangan Masyarakat Islam - Univ. Muhammadiyah Surakarta', 'Perempuan', 'Karyawan kontrak aktif dengan dedikasi tinggi pada program bina yatim dan mustahik produktif.', 1, '2026-10-01 03:59:19', '2026-10-01 03:59:19'),
	(5, 'KRY-2026-0005', 'Budi Santoso, S.Sos.I', 'Supervisor Pendistribusian', 3, 'Kandidat Promosi Kadiv', '2023-05-15', '0812-7890-1234', 'budi.santoso@lazismu.org', 'S1 Dakwah & Komunikasi - Univ. Muhammadiyah Jakarta', 'Laki-laki', 'Kandidat promosi Kepala Divisi Pendistribusian atas capaian penyaluran qurban dan bencana.', 1, '2026-10-01 03:59:19', '2026-10-01 03:59:19'),
	(6, 'KRY-2026-0006', 'Dewi Lestari, S.E.I', 'Kepala Divisi Penghimpunan', 2, 'Kadiv', '2022-02-01', '0813-2468-1357', 'dewi.lestari@lazismu.org', 'S1 Ekonomi Islam - Univ. Muhammadiyah Yogyakarta', 'Perempuan', 'Kepala Divisi Penghimpunan periode berjalan.', 1, '2026-10-01 03:59:19', '2026-10-01 03:59:19');

-- Dumping structure for table lazismu_assessment.employee_status_histories
CREATE TABLE IF NOT EXISTS `employee_status_histories` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `employee_id` bigint unsigned NOT NULL,
  `old_status` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `new_status` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `reason` text COLLATE utf8mb4_unicode_ci,
  `assessment_id` bigint unsigned DEFAULT NULL,
  `changed_by` bigint unsigned DEFAULT NULL,
  `changed_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `employee_id` (`employee_id`),
  KEY `changed_by` (`changed_by`),
  CONSTRAINT `employee_status_histories_ibfk_1` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON DELETE CASCADE,
  CONSTRAINT `employee_status_histories_ibfk_2` FOREIGN KEY (`changed_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dumping data for table lazismu_assessment.employee_status_histories: ~7 rows (approximately)
INSERT INTO `employee_status_histories` (`id`, `employee_id`, `old_status`, `new_status`, `reason`, `assessment_id`, `changed_by`, `changed_at`) VALUES
	(1, 1, NULL, 'Calon Karyawan', 'Data kandidat rekrutmen gelombang I tahun 2026.', 1, 1, '2026-01-20 02:00:00'),
	(2, 2, NULL, 'Calon Karyawan', 'Data kandidat rekrutmen bidang media.', 4, 1, '2026-01-22 02:00:00'),
	(3, 3, NULL, 'Karyawan Studi', 'Memasuki masa studi/probation tiga bulan.', 2, 1, '2025-10-01 01:00:00'),
	(4, 4, NULL, 'Karyawan Kontrak', 'Status karyawan kontrak aktif.', NULL, 1, '2025-03-01 01:00:00'),
	(5, 5, NULL, 'Kandidat Promosi Kadiv', 'Diajukan sebagai kandidat promosi Kepala Divisi.', 3, 1, '2025-12-15 02:00:00'),
	(6, 5, 'Kandidat Promosi Kadiv', 'Kadiv', 'Promosi disetujui dan SK pengangkatan diterbitkan.', 3, 3, '2025-12-28 10:00:00'),
	(7, 6, NULL, 'Kadiv', 'Kepala Divisi Penghimpunan periode berjalan.', NULL, 1, '2022-02-01 01:00:00');

-- Dumping structure for table lazismu_assessment.indicators
CREATE TABLE IF NOT EXISTS `indicators` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `indicator_code` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `assessment_type_id` bigint unsigned NOT NULL,
  `name` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `weight` decimal(5,2) NOT NULL,
  `scale_min` decimal(5,2) DEFAULT '1.00',
  `scale_max` decimal(5,2) DEFAULT '10.00',
  `display_order` int DEFAULT '1',
  `is_active` tinyint(1) DEFAULT '1',
  `created_by` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `indicator_code` (`indicator_code`),
  KEY `assessment_type_id` (`assessment_type_id`),
  KEY `created_by` (`created_by`),
  CONSTRAINT `indicators_ibfk_1` FOREIGN KEY (`assessment_type_id`) REFERENCES `assessment_types` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `indicators_ibfk_2` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=15 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dumping data for table lazismu_assessment.indicators: ~14 rows (approximately)
INSERT INTO `indicators` (`id`, `indicator_code`, `assessment_type_id`, `name`, `description`, `weight`, `scale_min`, `scale_max`, `display_order`, `is_active`, `created_by`, `created_at`, `updated_at`) VALUES
	(1, 'IND-001', 1, 'Komitmen', 'Kesungguhan dan dedikasi terhadap visi, misi, dan nilai perjuangan kemanusiaan Lazismu', 25.00, 1.00, 10.00, 1, 1, 1, '2026-10-01 04:02:30', '2026-10-01 04:02:30'),
	(2, 'IND-002', 1, 'Loyalitas', 'Kesetiaan pada amanah organisasi, kepatuhan kode etik amil, dan etos persyarikatan', 25.00, 1.00, 10.00, 2, 1, 1, '2026-10-01 04:02:30', '2026-10-01 04:02:30'),
	(3, 'IND-003', 1, 'Empati', 'Kepekaan sosial, kepedulian terhadap kaum dhuafa, dan kemampuan menjalin hubungan kemanusiaan', 25.00, 1.00, 10.00, 3, 1, 1, '2026-10-01 04:02:30', '2026-10-01 04:02:30'),
	(4, 'IND-004', 1, 'Inisiatif', 'Proaktif dalam mencari solusi, mandiri bekerja, dan sigap mengambil tindakan solutif', 25.00, 1.00, 10.00, 4, 1, 1, '2026-10-01 04:02:30', '2026-10-01 04:02:30'),
	(5, 'IND-005', 2, 'Kedisiplinan & Integritas', 'Kepatuhan terhadap SOP Lazismu, jam kerja, absensi, dan kejujuran dalam pelaporan', 20.00, 1.00, 10.00, 1, 1, 1, '2026-10-01 04:02:30', '2026-10-01 04:02:30'),
	(6, 'IND-006', 2, 'Kualitas & Ketepatan Kerja', 'Kerapian hasil kerja, akurasi data program/keuangan, dan minim kesalahan', 25.00, 1.00, 10.00, 2, 1, 1, '2026-10-01 04:02:30', '2026-10-01 04:02:30'),
	(7, 'IND-007', 2, 'Kerjasama Tim & Komunikasi', 'Kemampuan berkoordinasi lintas divisi dan sopan santun komunikasi amil', 20.00, 1.00, 10.00, 3, 1, 1, '2026-10-01 04:02:30', '2026-10-01 04:02:30'),
	(8, 'IND-008', 2, 'Pemahaman AIK & ZISKA', 'Penguasaan nilai Al-Islam & Kemuhammadiyahan serta fiqih zakat infaq sedekah', 20.00, 1.00, 10.00, 4, 1, 1, '2026-10-01 04:02:30', '2026-10-01 04:02:30'),
	(9, 'IND-009', 2, 'Adaptasi & Respon Masalah', 'Kemampuan menyerap arahan atasan dan sigap menyelesaikan kendala lapangan', 15.00, 1.00, 10.00, 5, 1, 1, '2026-10-01 04:02:30', '2026-10-01 04:02:30'),
	(10, 'IND-010', 3, 'Kepemimpinan Strategis (Leadership)', 'Kemampuan memimpin tim divisi, membimbing staf, dan mengarahkan target program', 25.00, 1.00, 10.00, 1, 1, 1, '2026-10-01 04:02:30', '2026-10-01 04:02:30'),
	(11, 'IND-011', 3, 'Visi Inovasi & Pengembangan Lembaga', 'Gagasan terobosan dalam digitalisasi, fundraising, atau efisiensi penyaluran amil', 20.00, 1.00, 10.00, 2, 1, 1, '2026-10-01 04:02:30', '2026-10-01 04:02:30'),
	(12, 'IND-012', 3, 'Manajemen Risiko & Pengambilan Keputusan', 'Ketegasan, ketepatan kalkulasi dampak, dan kepatuhan regulasi audit syariah', 20.00, 1.00, 10.00, 3, 1, 1, '2026-10-01 04:02:30', '2026-10-01 04:02:30'),
	(13, 'IND-013', 3, 'Integritas & Keteladanan Amil (AIK)', 'Moralitas tinggi, keikhlasan berkhidmat, dan menjadi teladan bagi amil junior', 20.00, 1.00, 10.00, 4, 1, 1, '2026-10-01 04:02:30', '2026-10-01 04:02:30'),
	(14, 'IND-014', 3, 'Kemampuan Networking & Diplomasi Mitra', 'Keahlian bernegosiasi dengan muzakki institusi, mitra korporat, dan persyarikatan', 15.00, 1.00, 10.00, 5, 1, 1, '2026-10-01 04:02:30', '2026-10-01 04:02:30');

-- Dumping structure for table lazismu_assessment.notifications
CREATE TABLE IF NOT EXISTS `notifications` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned DEFAULT NULL,
  `role_id` bigint unsigned DEFAULT NULL,
  `assessment_id` bigint unsigned DEFAULT NULL,
  `type` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `title` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `message` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_read` tinyint(1) DEFAULT '0',
  `read_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `user_id` (`user_id`),
  KEY `role_id` (`role_id`),
  KEY `assessment_id` (`assessment_id`),
  CONSTRAINT `notifications_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `notifications_ibfk_2` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE CASCADE,
  CONSTRAINT `notifications_ibfk_3` FOREIGN KEY (`assessment_id`) REFERENCES `assessments` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dumping data for table lazismu_assessment.notifications: ~4 rows (approximately)
INSERT INTO `notifications` (`id`, `user_id`, `role_id`, `assessment_id`, `type`, `title`, `message`, `is_read`, `read_at`, `created_at`) VALUES
	(1, NULL, 2, 1, 'review_needed', 'Penilaian Baru Perlu Direview', 'SDA telah mengajukan penilaian Rekrutmen untuk Muhammad Iqbal Pratama (KRY-2026-0001).', 0, NULL, '2026-01-22 07:30:00'),
	(2, NULL, 3, 2, 'approval_needed', 'Pengajuan Menunggu Approval', 'Kadiv telah menyetujui evaluasi Studi → Kontrak untuk Rian Hidayat, S.E (KRY-2026-0003). Menunggu persetujuan Anda.', 0, NULL, '2026-01-10 09:15:00'),
	(3, 1, NULL, 4, 'revision_requested', 'Catatan Revisi dari Kadiv', 'Penilaian Siti Nur Aisyah, S.Kom (KRY-2026-0002) memerlukan revisi berkas oleh Kadiv.', 0, NULL, '2026-01-25 04:20:00'),
	(4, 1, NULL, 3, 'approved', 'Promosi Kadiv Disetujui!', 'Manager Eksekutif telah menyetujui Promosi Kadiv untuk Budi Santoso, S.Sos.I (KRY-2026-0005).', 1, '2025-12-28 10:05:00', '2025-12-28 10:00:00');

-- Dumping structure for table lazismu_assessment.promotion_details
CREATE TABLE IF NOT EXISTS `promotion_details` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `assessment_id` bigint unsigned NOT NULL,
  `current_position` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `proposed_position` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `current_division_id` bigint unsigned DEFAULT NULL,
  `proposed_division_id` bigint unsigned DEFAULT NULL,
  `recommendation` text COLLATE utf8mb4_unicode_ci,
  `sk_number` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sk_date` date DEFAULT NULL,
  `effective_date` date DEFAULT NULL,
  `inauguration_date` date DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_promotion_assessment` (`assessment_id`),
  KEY `current_division_id` (`current_division_id`),
  KEY `proposed_division_id` (`proposed_division_id`),
  CONSTRAINT `promotion_details_ibfk_1` FOREIGN KEY (`assessment_id`) REFERENCES `assessments` (`id`) ON DELETE CASCADE,
  CONSTRAINT `promotion_details_ibfk_2` FOREIGN KEY (`current_division_id`) REFERENCES `divisions` (`id`) ON DELETE SET NULL,
  CONSTRAINT `promotion_details_ibfk_3` FOREIGN KEY (`proposed_division_id`) REFERENCES `divisions` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dumping data for table lazismu_assessment.promotion_details: ~1 rows (approximately)
INSERT INTO `promotion_details` (`id`, `assessment_id`, `current_position`, `proposed_position`, `current_division_id`, `proposed_division_id`, `recommendation`, `sk_number`, `sk_date`, `effective_date`, `inauguration_date`, `created_at`, `updated_at`) VALUES
	(1, 3, 'Supervisor Pendistribusian', 'Kepala Divisi Pendistribusian & Pendayagunaan', 3, 3, 'Rekomendasi A - Sangat Layak Promosi', 'SK-001/LAZISMU/DE/I/2026', '2025-12-28', '2026-01-01', '2026-01-05', '2026-10-01 04:08:06', '2026-10-01 04:08:06');

-- Dumping structure for table lazismu_assessment.roles
CREATE TABLE IF NOT EXISTS `roles` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `display_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dumping data for table lazismu_assessment.roles: ~3 rows (approximately)
INSERT INTO `roles` (`id`, `name`, `display_name`, `description`, `created_at`, `updated_at`) VALUES
	(1, 'sda', 'SDA / Penilai', 'Mengelola data karyawan, indikator, dan melakukan penilaian', '2026-10-01 02:19:16', '2026-10-01 03:56:11'),
	(2, 'kadiv', 'Kepala Divisi', 'Melakukan review terhadap hasil penilaian dari SDA', '2026-10-01 02:19:16', '2026-10-01 03:55:36'),
	(3, 'manager', 'Manager Eksekutif', 'Melakukan approval akhir untuk pengajuan yang memerlukan persetujuan manager', '2026-10-01 02:19:16', '2026-10-01 03:55:04');

-- Dumping structure for table lazismu_assessment.users
CREATE TABLE IF NOT EXISTS `users` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `role_id` bigint unsigned NOT NULL,
  `username` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `password` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `division_id` bigint unsigned DEFAULT NULL,
  `avatar` varchar(10) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_active` tinyint(1) DEFAULT '1',
  `last_login_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `username` (`username`),
  KEY `fk_users_role` (`role_id`),
  CONSTRAINT `fk_users_role` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dumping data for table lazismu_assessment.users: ~3 rows (approximately)
INSERT INTO `users` (`id`, `role_id`, `username`, `password`, `name`, `email`, `division_id`, `avatar`, `is_active`, `last_login_at`, `created_at`, `updated_at`) VALUES
	(1, 1, 'sda', '$2y$12$xGllgcmiTmy0QSOsokUNKe8Yh/xeaM3YAs3hzyGxTYQymXJCAdIxW', 'Fatimatun Azzahra, S.Psi', 'sda@lazismu.org', 1, 'FA', 1, NULL, '2026-10-01 03:48:08', '2026-10-01 03:48:08'),
	(2, 2, 'kadiv', '$2y$12$H.TvU.89NyJBjfQemnwZ5ezcGa4lFY5aJ0.aUjSg0q7C8.gS4Ddf2', 'Ahmad Fauzi, M.E', 'kadiv@lazismu.org', 3, 'AF', 1, NULL, '2026-10-01 03:48:08', '2026-10-01 03:48:08'),
	(3, 3, 'manager', '$2y$12$GmWnVCjhU3anqAlVzFpLE.4vlX0glnv9Xj8xsMAJBn7ap9NyttzD6', 'Drs. H. Muhammad Ridwan, M.M', 'manager@lazismu.org', 7, 'MR', 1, NULL, '2026-10-01 03:48:08', '2026-10-01 03:48:08');

/*!40103 SET TIME_ZONE=IFNULL(@OLD_TIME_ZONE, 'system') */;
/*!40101 SET SQL_MODE=IFNULL(@OLD_SQL_MODE, '') */;
/*!40014 SET FOREIGN_KEY_CHECKS=IFNULL(@OLD_FOREIGN_KEY_CHECKS, 1) */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40111 SET SQL_NOTES=IFNULL(@OLD_SQL_NOTES, 1) */;
