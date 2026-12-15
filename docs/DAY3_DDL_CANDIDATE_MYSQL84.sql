-- DAY 3 — CANDIDATE DDL FOR PROJECT-TEAM REVIEW ONLY.
-- Source: repository Laravel migrations. This is not official DDL, proof of
-- current database structure, or authorization to execute against any server.
-- No SQL in this file has been executed.
--
-- CORE SCHEMA BLOCKED:
-- The baseline migration only checks that 19 core tables exist and that the
-- schema contains 31 foreign-key rows. It does not define those tables.
-- Obtain the project's authoritative core schema source and provenance before
-- creating or altering objects that depend on the core schema. DBA review may
-- be useful, but is not assumed to be the only source of project truth.
--
-- Required external parent tables for Question Bank:
--   `users` (`id`), `assessment_types` (`id`), `indicators` (`id`),
--   `assessments` (`id`) — compatible keys must be confirmed from the
--   authoritative project schema source.
--
-- Table charset/collation and SQL mode are not declared by the migrations and
-- are intentionally omitted. Only the explicit Question Bank column
-- collations are included. Support-table string() and morphs() use Laravel's
-- default string length (255); confirm generated SQL against the installed
-- Laravel 13 schema grammar. Laravel-generated support index names below use
-- the framework naming convention; those names are not explicit in migration
-- source and should be confirmed before treating this as approved DDL.
--
-- The create migrations set InnoDB only for the six Question Bank tables.
-- No engine is added to support tables because their migrations do not set it.
--
-- The three CHECKs targeted by
-- 2026_11_22_000001_correct_question_bank_check_constraints.php are emitted
-- here in their corrected target form. That migration validates three
-- recognized old/target definitions and historical rows, and only replaces
-- a known weaker definition. Its rollback restores weaker definitions.
-- The nine CHECKs below are the six create-migration checks plus those three
-- target checks; no explicit ENFORCED clause is present in the create source.

-- SUPPORT TABLES — repository migrations, independent of the core schema.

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

-- QUESTION BANK TABLES — repository migrations, in foreign-key order.
-- The parent tables listed in the header must already exist with compatible
-- referenced keys. No core-table CREATE statement is inferred here.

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

-- CORE TABLE ALTERATION — source migration:
-- 2026_10_05_130000_add_business_trip_days_to_assessment_attendance.php
-- The source adds this column only when absent, after the externally defined
-- `sick` column. It is intentionally not an executable statement here because
-- the core table definition and its existing column order are not available.
-- Candidate fragment for project-source reconciliation only:
-- ALTER TABLE `assessment_attendance`
--     ADD COLUMN `business_trip_days` INT UNSIGNED NOT NULL DEFAULT 0 AFTER `sick`;
--
-- CORE TABLES NOT DEFINED HERE:
-- roles, users, divisions, employees, employee_status_histories,
-- assessment_types, assessment_periods, indicators, assessments,
-- assessment_scores, assessment_attendance, assessment_interviews,
-- assessment_tests, assessment_files, promotion_details, assessment_reviews,
-- assessment_histories, audit_logs, notifications.
-- Obtain and approve their complete schema from the project's authoritative
-- source. DBA review can be included if designated by the project. The
-- baseline count of 31 foreign keys is not a definition or identity-level
-- validation.
--
-- Laravel's `migrations` ledger table is framework-managed and is not created
-- by one of the checked-in application migrations listed in the inventory.
