-- DAY 3 — COMPLETE SCHEMA DDL CANDIDATE FOR REVIEW AND OFFLINE VALIDATION PREPARATION.
-- This is a candidate assembled from the two named candidate files; it is not approved DDL or an execution instruction.
-- Core source provenance: external project SQL referenced in DAY3_SCHEMA_SOURCE_DECISION.md; support and Question Bank sources: Laravel migrations.
-- Ordering: 19 core tables, the final assessment_scores alteration, 7 Laravel support tables, then 6 Question Bank tables.
-- Do not apply to a shared or existing database. The source files include CREATE TABLE IF NOT EXISTS for core tables; validate only against a confirmed blank disposable target after authorization.
-- Support-table engine, table charset/collation, Laravel-generated lengths/index details, and server defaults are not inferred where migrations do not declare them.
-- Question Bank includes its 9 target CHECK constraints, including the 3 corrected targets from 2026_11_22_000001_correct_question_bank_check_constraints.php.
-- No row data or database-selection statements are included. MySQL parsing, CHECK enforcement, and actual server compatibility have not been tested.
-- Static inventory: 32 tables, 32 primary keys, 44 foreign keys, 26 unique keys, 46 non-unique indexes, 18 CHECK constraints, and 1 generated column.
-- Review warnings: core SQL is outside the Git repository; the baseline migration verifies only table presence and aggregate FK count; this merge does not prove actual schema equivalence.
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

CREATE TABLE `password_reset_tokens` (
    `email` VARCHAR(255) NOT NULL,
    `token` VARCHAR(255) NOT NULL,
    `created_at` TIMESTAMP NULL,
    PRIMARY KEY (`email`)
);

CREATE TABLE `cache` (
    `key` VARCHAR(255) NOT NULL,
    `value` MEDIUMTEXT NOT NULL,
    `expiration` BIGINT NOT NULL,
    PRIMARY KEY (`key`),
    KEY `cache_expiration_index` (`expiration`)
);

CREATE TABLE `cache_locks` (
    `key` VARCHAR(255) NOT NULL,
    `owner` VARCHAR(255) NOT NULL,
    `expiration` BIGINT NOT NULL,
    PRIMARY KEY (`key`),
    KEY `cache_locks_expiration_index` (`expiration`)
);

CREATE TABLE `jobs` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `queue` VARCHAR(255) NOT NULL,
    `payload` LONGTEXT NOT NULL,
    `attempts` SMALLINT UNSIGNED NOT NULL,
    `reserved_at` INT UNSIGNED NULL,
    `available_at` INT UNSIGNED NOT NULL,
    `created_at` INT UNSIGNED NOT NULL,
    PRIMARY KEY (`id`),
    KEY `jobs_queue_index` (`queue`)
);

CREATE TABLE `job_batches` (
    `id` VARCHAR(255) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `total_jobs` INT NOT NULL,
    `pending_jobs` INT NOT NULL,
    `failed_jobs` INT NOT NULL,
    `failed_job_ids` LONGTEXT NOT NULL,
    `options` MEDIUMTEXT NULL,
    `cancelled_at` INT NULL,
    `created_at` INT NOT NULL,
    `finished_at` INT NULL,
    PRIMARY KEY (`id`)
);

CREATE TABLE `failed_jobs` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `uuid` VARCHAR(255) NOT NULL,
    `connection` VARCHAR(255) NOT NULL,
    `queue` VARCHAR(255) NOT NULL,
    `payload` LONGTEXT NOT NULL,
    `exception` LONGTEXT NOT NULL,
    `failed_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `failed_jobs_uuid_unique` (`uuid`),
    KEY `failed_jobs_connection_queue_failed_at_index`
        (`connection`, `queue`, `failed_at`)
);

CREATE TABLE `personal_access_tokens` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `tokenable_type` VARCHAR(255) NOT NULL,
    `tokenable_id` BIGINT UNSIGNED NOT NULL,
    `name` TEXT NOT NULL,
    `token` VARCHAR(64) NOT NULL,
    `abilities` TEXT NULL,
    `last_used_at` TIMESTAMP NULL,
    `expires_at` TIMESTAMP NULL,
    `created_at` TIMESTAMP NULL,
    `updated_at` TIMESTAMP NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `personal_access_tokens_token_unique` (`token`),
    KEY `personal_access_tokens_tokenable_type_tokenable_id_index`
        (`tokenable_type`, `tokenable_id`),
    KEY `personal_access_tokens_expires_at_index` (`expires_at`)
);

CREATE TABLE `questions` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `archived_at` DATETIME(6) NULL,
    `created_by` BIGINT UNSIGNED NOT NULL,
    `created_at` DATETIME(6) NOT NULL,
    `updated_at` DATETIME(6) NOT NULL,
    PRIMARY KEY (`id`),
    KEY `ix_q_created_by` (`created_by`),
    CONSTRAINT `fk_q_created_by`
        FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
        ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE `question_versions` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `question_id` BIGINT UNSIGNED NOT NULL,
    `version_number` INT UNSIGNED NOT NULL,
    `prompt` TEXT NOT NULL,
    `response_type` VARCHAR(10) COLLATE utf8mb4_bin NOT NULL,
    `scale_min` DECIMAL(5,2) NULL,
    `scale_max` DECIMAL(5,2) NULL,
    `created_by` BIGINT UNSIGNED NOT NULL,
    `created_at` DATETIME(6) NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_qv_question_ver` (`question_id`, `version_number`),
    UNIQUE KEY `uq_qv_id_question` (`id`, `question_id`),
    UNIQUE KEY `uq_qv_id_response` (`id`, `response_type`),
    KEY `ix_qv_question_created` (`question_id`, `created_at`),
    KEY `ix_qv_created_by` (`created_by`),
    CONSTRAINT `fk_qv_question`
        FOREIGN KEY (`question_id`) REFERENCES `questions` (`id`)
        ON DELETE RESTRICT,
    CONSTRAINT `fk_qv_created_by`
        FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
        ON DELETE RESTRICT,
    CONSTRAINT `ck_qv_version`
        CHECK (`version_number` >= 1),
    CONSTRAINT `ck_qv_response_scale`
        CHECK (
            (
                `response_type` = 'SCORE'
                AND `scale_min` IS NOT NULL
                AND `scale_max` IS NOT NULL
                AND `scale_min` >= 0
                AND `scale_max` > 0
                AND `scale_min` < `scale_max`
            )
            OR
            (
                `response_type` = 'TEXT'
                AND `scale_min` IS NULL
                AND `scale_max` IS NULL
            )
        )
) ENGINE=InnoDB;

CREATE TABLE `question_bank_configurations` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `assessment_type_id` BIGINT UNSIGNED NOT NULL,
    `version_number` INT UNSIGNED NOT NULL,
    `status` VARCHAR(12) COLLATE utf8mb4_bin NOT NULL,
    `published_at` DATETIME(6) NULL,
    `created_by` BIGINT UNSIGNED NOT NULL,
    `created_at` DATETIME(6) NOT NULL,
    `updated_at` DATETIME(6) NOT NULL,
    `published_for_type_id` BIGINT UNSIGNED
        GENERATED ALWAYS AS (
            IF(`status` = 'PUBLISHED', `assessment_type_id`, NULL)
        ) VIRTUAL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_qbc_type_version` (`assessment_type_id`, `version_number`),
    UNIQUE KEY `uq_qbc_published_type` (`published_for_type_id`),
    KEY `ix_qbc_type_status` (`assessment_type_id`, `status`),
    KEY `ix_qbc_created_by` (`created_by`),
    CONSTRAINT `fk_qbc_type`
        FOREIGN KEY (`assessment_type_id`) REFERENCES `assessment_types` (`id`)
        ON DELETE RESTRICT,
    CONSTRAINT `fk_qbc_created_by`
        FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
        ON DELETE RESTRICT,
    CONSTRAINT `ck_qbc_status`
        CHECK (`status` IN ('DRAFT', 'PUBLISHED', 'SUPERSEDED'))
) ENGINE=InnoDB;

CREATE TABLE `question_bank_configuration_items` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `configuration_id` BIGINT UNSIGNED NOT NULL,
    `question_id` BIGINT UNSIGNED NOT NULL,
    `question_version_id` BIGINT UNSIGNED NOT NULL,
    `indicator_id` BIGINT UNSIGNED NULL,
    `is_required` TINYINT(1) NOT NULL,
    `display_order` INT UNSIGNED NOT NULL,
    `created_at` DATETIME(6) NOT NULL,
    `updated_at` DATETIME(6) NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_qbci_config_question` (`configuration_id`, `question_id`),
    UNIQUE KEY `uq_qbci_id_config_qv` (`id`, `configuration_id`, `question_version_id`),
    UNIQUE KEY `uq_qbci_id_indicator` (`id`, `indicator_id`),
    KEY `ix_qbci_config_order` (`configuration_id`, `display_order`, `id`),
    KEY `ix_qbci_qv_question` (`question_version_id`, `question_id`),
    KEY `ix_qbci_indicator` (`indicator_id`),
    CONSTRAINT `fk_qbci_configuration`
        FOREIGN KEY (`configuration_id`)
        REFERENCES `question_bank_configurations` (`id`)
        ON DELETE RESTRICT,
    CONSTRAINT `fk_qbci_version_question`
        FOREIGN KEY (`question_version_id`, `question_id`)
        REFERENCES `question_versions` (`id`, `question_id`)
        ON DELETE RESTRICT,
    CONSTRAINT `fk_qbci_indicator`
        FOREIGN KEY (`indicator_id`) REFERENCES `indicators` (`id`)
        ON DELETE RESTRICT,
    CONSTRAINT `ck_qbci_required`
        CHECK (`is_required` IN (0, 1)),
    CONSTRAINT `ck_qbci_order`
        CHECK (`display_order` >= 1)
) ENGINE=InnoDB;

CREATE TABLE `assessment_question_snapshots` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `assessment_id` BIGINT UNSIGNED NOT NULL,
    `configuration_id` BIGINT UNSIGNED NOT NULL,
    `configuration_item_id` BIGINT UNSIGNED NOT NULL,
    `question_version_id` BIGINT UNSIGNED NOT NULL,
    `prompt_snapshot` TEXT NOT NULL,
    `response_type_snapshot` VARCHAR(10) COLLATE utf8mb4_bin NOT NULL,
    `is_required_snapshot` TINYINT(1) NOT NULL,
    `display_order_snapshot` INT UNSIGNED NOT NULL,
    `question_scale_min_snapshot` DECIMAL(5,2) NULL,
    `question_scale_max_snapshot` DECIMAL(5,2) NULL,
    `indicator_id` BIGINT UNSIGNED NULL,
    `indicator_code_snapshot` VARCHAR(30) NULL,
    `indicator_name_snapshot` VARCHAR(200) NULL,
    `indicator_scale_min_snapshot` DECIMAL(5,2) NULL,
    `indicator_scale_max_snapshot` DECIMAL(5,2) NULL,
    `indicator_weight_snapshot` DECIMAL(5,2) NULL,
    `created_at` DATETIME(6) NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_aqs_assessment_item` (`assessment_id`, `configuration_item_id`),
    UNIQUE KEY `uq_aqs_id_response` (`id`, `response_type_snapshot`),
    KEY `ix_aqs_assessment_order` (`assessment_id`, `display_order_snapshot`, `id`),
    KEY `ix_aqs_assessment_indicator` (`assessment_id`, `indicator_id`),
    KEY `ix_aqs_item_config_version`
        (`configuration_item_id`, `configuration_id`, `question_version_id`),
    KEY `ix_aqs_item_indicator` (`configuration_item_id`, `indicator_id`),
    KEY `ix_aqs_version_response` (`question_version_id`, `response_type_snapshot`),
    CONSTRAINT `fk_aqs_assessment`
        FOREIGN KEY (`assessment_id`) REFERENCES `assessments` (`id`)
        ON DELETE RESTRICT,
    CONSTRAINT `fk_aqs_item_config_version`
        FOREIGN KEY (`configuration_item_id`, `configuration_id`, `question_version_id`)
        REFERENCES `question_bank_configuration_items`
            (`id`, `configuration_id`, `question_version_id`)
        ON DELETE RESTRICT,
    CONSTRAINT `fk_aqs_item_indicator`
        FOREIGN KEY (`configuration_item_id`, `indicator_id`)
        REFERENCES `question_bank_configuration_items` (`id`, `indicator_id`)
        ON DELETE RESTRICT,
    CONSTRAINT `fk_aqs_version_response`
        FOREIGN KEY (`question_version_id`, `response_type_snapshot`)
        REFERENCES `question_versions` (`id`, `response_type`)
        ON DELETE RESTRICT,
    CONSTRAINT `ck_aqs_required`
        CHECK (`is_required_snapshot` IN (0, 1)),
    CONSTRAINT `ck_aqs_order`
        CHECK (`display_order_snapshot` >= 1),
    CONSTRAINT `ck_aqs_snapshot_shape`
        CHECK (
            (
                `response_type_snapshot` = 'SCORE'
                AND `question_scale_min_snapshot` IS NOT NULL
                AND `question_scale_max_snapshot` IS NOT NULL
                AND `question_scale_min_snapshot` >= 0
                AND `question_scale_max_snapshot` > 0
                AND `question_scale_min_snapshot` < `question_scale_max_snapshot`
                AND `indicator_id` IS NOT NULL
                AND `indicator_code_snapshot` IS NOT NULL
                AND `indicator_name_snapshot` IS NOT NULL
                AND `indicator_scale_min_snapshot` IS NOT NULL
                AND `indicator_scale_max_snapshot` IS NOT NULL
                AND `indicator_scale_min_snapshot` >= 0
                AND `indicator_scale_max_snapshot` > 0
                AND `indicator_weight_snapshot` IS NOT NULL
                AND `indicator_scale_min_snapshot` < `indicator_scale_max_snapshot`
            )
            OR
            (
                `response_type_snapshot` = 'TEXT'
                AND `question_scale_min_snapshot` IS NULL
                AND `question_scale_max_snapshot` IS NULL
                AND (
                    (
                        `indicator_id` IS NULL
                        AND `indicator_code_snapshot` IS NULL
                        AND `indicator_name_snapshot` IS NULL
                        AND `indicator_scale_min_snapshot` IS NULL
                        AND `indicator_scale_max_snapshot` IS NULL
                        AND `indicator_weight_snapshot` IS NULL
                    )
                    OR
                    (
                        `indicator_id` IS NOT NULL
                        AND `indicator_code_snapshot` IS NOT NULL
                        AND `indicator_name_snapshot` IS NOT NULL
                        AND `indicator_scale_min_snapshot` IS NOT NULL
                        AND `indicator_scale_max_snapshot` IS NOT NULL
                        AND `indicator_scale_min_snapshot` >= 0
                        AND `indicator_scale_max_snapshot` > 0
                        AND `indicator_weight_snapshot` IS NOT NULL
                        AND `indicator_scale_min_snapshot` < `indicator_scale_max_snapshot`
                    )
                )
            )
        )
) ENGINE=InnoDB;

CREATE TABLE `assessment_answers` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `snapshot_id` BIGINT UNSIGNED NOT NULL,
    `response_type` VARCHAR(10) COLLATE utf8mb4_bin NOT NULL,
    `score_value` DECIMAL(5,2) NULL,
    `text_value` TEXT NULL,
    `created_at` DATETIME(6) NOT NULL,
    `updated_at` DATETIME(6) NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_aa_snapshot` (`snapshot_id`),
    KEY `ix_aa_snapshot_response` (`snapshot_id`, `response_type`),
    CONSTRAINT `fk_aa_snapshot_response`
        FOREIGN KEY (`snapshot_id`, `response_type`)
        REFERENCES `assessment_question_snapshots` (`id`, `response_type_snapshot`)
        ON DELETE RESTRICT,
    CONSTRAINT `ck_aa_shape`
        CHECK (
            (
                `response_type` = 'SCORE'
                AND `score_value` IS NOT NULL
                AND `score_value` >= 0
                AND `text_value` IS NULL
            )
            OR
            (
                `response_type` = 'TEXT'
                AND `score_value` IS NULL
                AND `text_value` IS NOT NULL
            )
        )
) ENGINE=InnoDB;

