-- DAY 3 — CORE DDL CANDIDATE FOR REVIEW; NOT AN EXECUTION SCRIPT.
-- Source: D:\lazismu-assessment\lazismu-backend\lazismu_assessment_revised.sql, supplied outside this Git checkout.
-- The source header states MySQL 8.4.3 and HeidiSQL 12.8; neither provenance nor compatibility is independently verified.
-- Schema statements only: no CREATE DATABASE, USE, INSERT, UPDATE, DELETE, or other row data is included.
-- Table AUTO_INCREMENT starting counters from the data export were omitted; these are data-state values, not table structure.
-- The source ALTER for assessment_scores is retained to represent its final declared columns and CHECK.
-- business_trip_days is included from the later Laravel migration, absent from the source CREATE TABLE.
-- Engine, charset, and collation are retained exactly where declared in the source; server defaults are not inferred.
-- Definitions are arranged in parent-before-child foreign-key order. Review all FKs against the six Question Bank definitions before combining candidates.
CREATE TABLE IF NOT EXISTS `roles` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `display_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `assessment_types` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `is_active` tinyint(1) DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `assessment_periods` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `start_date` date DEFAULT NULL,
  `end_date` date DEFAULT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `is_active` tinyint(1) DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `assessment_periods_date_range_check` CHECK (
    `start_date` IS NULL OR `end_date` IS NULL OR `end_date` >= `start_date`
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
  KEY `fk_users_division` (`division_id`),
  CONSTRAINT `fk_users_role` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_users_division` FOREIGN KEY (`division_id`) REFERENCES `divisions` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `indicators` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `indicator_code` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `assessment_type_id` bigint unsigned NOT NULL,
  `name` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `weight` decimal(5,2) NOT NULL,
  `scale_min` decimal(5,2) NOT NULL DEFAULT '1.00',
  `scale_max` decimal(5,2) NOT NULL DEFAULT '10.00',
  `display_order` int NOT NULL DEFAULT '1',
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_by` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `indicator_code` (`indicator_code`),
  KEY `assessment_type_id` (`assessment_type_id`),
  KEY `created_by` (`created_by`),
  CONSTRAINT `indicators_ibfk_1` FOREIGN KEY (`assessment_type_id`) REFERENCES `assessment_types` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `indicators_ibfk_2` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `indicators_weight_check` CHECK (`weight` BETWEEN 0.00 AND 100.00),
  CONSTRAINT `indicators_scale_check` CHECK (`scale_min` < `scale_max`),
  CONSTRAINT `indicators_display_order_check` CHECK (`display_order` >= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
  `total_score` decimal(10,2) NOT NULL DEFAULT '0.00',
  `average_score` decimal(10,2) NOT NULL DEFAULT '0.00',
  `score_percentage` decimal(10,2) NOT NULL DEFAULT '0.00',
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
  CONSTRAINT `assessments_ibfk_4` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `assessments_score_percentage_check` CHECK (`score_percentage` BETWEEN 0.00 AND 100.00)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `assessment_attendance` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `assessment_id` bigint unsigned NOT NULL,
  `period_name` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `work_days` int NOT NULL DEFAULT '0',
  `present` int NOT NULL DEFAULT '0',
  `permit` int NOT NULL DEFAULT '0',
  `sick` int NOT NULL DEFAULT '0',
  `business_trip_days` int unsigned NOT NULL DEFAULT 0,
  `leave_days` int NOT NULL DEFAULT '0',
  `alpha` int NOT NULL DEFAULT '0',
  `late` int NOT NULL DEFAULT '0',
  `attendance_percentage` decimal(5,2) NOT NULL DEFAULT '0.00',
  `notes` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_assessment_attendance` (`assessment_id`),
  CONSTRAINT `assessment_attendance_ibfk_1` FOREIGN KEY (`assessment_id`) REFERENCES `assessments` (`id`) ON DELETE CASCADE,
  CONSTRAINT `assessment_attendance_nonnegative_check` CHECK (
    `work_days` >= 0 AND `present` >= 0 AND `permit` >= 0 AND `sick` >= 0
    AND `leave_days` >= 0 AND `alpha` >= 0 AND `late` >= 0
  ),
  CONSTRAINT `assessment_attendance_percentage_check` CHECK (`attendance_percentage` BETWEEN 0.00 AND 100.00)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `assessment_histories` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `assessment_id` bigint unsigned NOT NULL,
  `old_status` enum('DRAFT','DIAJUKAN','REVIEW_KADIV','REVIEW_MANAGER','PERLU_REVISI','DISETUJUI','DITOLAK','SELESAI') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `new_status` enum('DRAFT','DIAJUKAN','REVIEW_KADIV','REVIEW_MANAGER','PERLU_REVISI','DISETUJUI','DITOLAK','SELESAI') COLLATE utf8mb4_unicode_ci NOT NULL,
  `action` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `performed_by` bigint unsigned NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `assessment_id` (`assessment_id`),
  KEY `performed_by` (`performed_by`),
  CONSTRAINT `assessment_histories_ibfk_1` FOREIGN KEY (`assessment_id`) REFERENCES `assessments` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `assessment_histories_ibfk_2` FOREIGN KEY (`performed_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
  CONSTRAINT `assessment_reviews_ibfk_1` FOREIGN KEY (`assessment_id`) REFERENCES `assessments` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `assessment_reviews_ibfk_2` FOREIGN KEY (`reviewer_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `assessment_scores` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `assessment_id` bigint unsigned NOT NULL,
  `indicator_id` bigint unsigned NOT NULL,
  `score` decimal(5,2) NOT NULL,
  `weight_snapshot` decimal(5,2) DEFAULT NULL,
  `scale_min_snapshot` decimal(5,2) DEFAULT NULL,
  `scale_max_snapshot` decimal(5,2) DEFAULT NULL,
  `weighted_score` decimal(10,4) DEFAULT NULL,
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
  KEY `assessment_id` (`assessment_id`),
  KEY `changed_by` (`changed_by`),
  CONSTRAINT `employee_status_histories_ibfk_1` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `employee_status_histories_ibfk_3` FOREIGN KEY (`assessment_id`) REFERENCES `assessments` (`id`) ON DELETE SET NULL,
  CONSTRAINT `employee_status_histories_ibfk_2` FOREIGN KEY (`changed_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `notifications` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `assessment_id` bigint unsigned DEFAULT NULL,
  `type` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `title` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `message` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_read` tinyint(1) NOT NULL DEFAULT '0',
  `read_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `notifications_user_unread_created_index` (`user_id`,`is_read`,`created_at`),
  KEY `assessment_id` (`assessment_id`),
  CONSTRAINT `notifications_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `notifications_ibfk_2` FOREIGN KEY (`assessment_id`) REFERENCES `assessments` (`id`) ON DELETE SET NULL,
  CONSTRAINT `notifications_read_state_check` CHECK (
    (`is_read` = 0 AND `read_at` IS NULL) OR (`is_read` = 1 AND `read_at` IS NOT NULL)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE `assessment_scores`
  MODIFY `weight_snapshot` decimal(5,2) NOT NULL,
  MODIFY `scale_min_snapshot` decimal(5,2) NOT NULL,
  MODIFY `scale_max_snapshot` decimal(5,2) NOT NULL,
  MODIFY `weighted_score` decimal(10,4) NOT NULL,
  ADD CONSTRAINT `assessment_scores_snapshot_check` CHECK (
    `weight_snapshot` BETWEEN 0.00 AND 100.00
    AND `scale_min_snapshot` < `scale_max_snapshot`
    AND `score` BETWEEN `scale_min_snapshot` AND `scale_max_snapshot`
    AND `weighted_score` = ROUND(
      `score` / `scale_max_snapshot` * `weight_snapshot`,
      4
    )
  );
