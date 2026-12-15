-- CANDIDATE DDL FOR DBA REVIEW ONLY.
-- Do not execute directly. This source-derived artifact is not an approved
-- schema or authorization to change any database.
--
-- Prerequisites: `users`, `assessment_types`, `indicators`, and `assessments`
-- must already exist. Their referenced `id` columns and keys must be compatible
-- with the unsigned BIGINT foreign-key columns below. The six Question Bank
-- tables are ordered by their foreign-key dependencies.
--
-- Source migrations:
--   2026_11_19_000001_create_questions_table.php
--   2026_11_19_000002_create_question_versions_table.php
--   2026_11_19_000003_create_question_bank_configurations_table.php
--   2026_11_19_000004_create_question_bank_configuration_items_table.php
--   2026_11_19_000005_create_assessment_question_snapshots_table.php
--   2026_11_19_000006_create_assessment_answers_table.php
--   2026_11_22_000001_correct_question_bank_check_constraints.php
--
-- The create migrations set InnoDB and explicitly set utf8mb4_bin only on
-- `response_type`, `response_type_snapshot`, and `status`. They do not specify
-- table/database charset or collation, SQL mode, or explicit CHECK ENFORCED
-- attributes. Confirm effective defaults and CHECK enforcement on the target
-- MySQL 8.4 server before approval.
--
-- No DEFAULT clauses are declared by these migrations for the columns below.
-- `ON UPDATE` actions are also not declared; only the specified ON DELETE
-- RESTRICT actions are emitted here.
--
-- The six create migrations define nine CHECK constraints using the target
-- definitions below: ck_qv_version, ck_qv_response_scale, ck_qbc_status,
-- ck_qbci_required, ck_qbci_order, ck_aqs_required, ck_aqs_order,
-- ck_aqs_snapshot_shape, and ck_aa_shape. The correction migration recognizes
-- older weaker definitions of ck_qv_response_scale, ck_aqs_snapshot_shape,
-- and ck_aa_shape, then replaces only those recognized definitions after
-- validation. The target adds scale_min >= 0 and scale_max > 0 for SCORE
-- question versions; question/indicator scale lower and upper bounds in the
-- snapshot shape; and score_value >= 0 for SCORE answers. On a schema created
-- with these target definitions, those three checks are already at target;
-- the correction migration verifies them (including ENFORCED = YES) and does
-- not replace them. Its rollback restores weaker definitions, so it is
-- intentionally not represented as a rollback script here.

-- 1. Parent table prerequisite: users(id)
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

-- 2. Depends on questions and users.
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

-- 3. Depends on assessment_types and users.
CREATE TABLE `question_bank_configurations` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `assessment_type_id` BIGINT UNSIGNED NOT NULL,
    `version_number` INT UNSIGNED NOT NULL,
    `status` VARCHAR(12) COLLATE utf8mb4_bin NOT NULL,
    `published_at` DATETIME(6) NULL,
    `created_by` BIGINT UNSIGNED NOT NULL,
    `created_at` DATETIME(6) NOT NULL,
    `updated_at` DATETIME(6) NOT NULL,
    -- Nullable per migration; no NOT NULL/default is declared for this column.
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

-- 4. Depends on question_bank_configurations, question_versions, and indicators.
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

-- 5. Depends on assessments and the three preceding Question Bank tables.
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

-- 6. Depends on assessment_question_snapshots.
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
