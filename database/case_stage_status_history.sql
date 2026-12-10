-- Run this once against the FinFlow schema in MySQL Workbench.
-- Existing case stage labels are copied into the organization-scoped catalog.
-- Existing cases receive an initial stage and status history entry.

CREATE TABLE IF NOT EXISTS case_stages (
  id INT NOT NULL AUTO_INCREMENT,
  organization_id INT NOT NULL,
  case_type VARCHAR(100) NOT NULL,
  stage_name VARCHAR(100) NOT NULL,
  stage_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_case_stages_organization_id (organization_id, id),
  UNIQUE KEY uq_case_stages_type_name (organization_id, case_type, stage_name),
  KEY idx_case_stages_org_type_active_order (organization_id, case_type, is_active, stage_order),
  CONSTRAINT fk_case_stages_organization
    FOREIGN KEY (organization_id) REFERENCES organization (id)
    ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE cases
  ADD COLUMN current_stage_id INT NULL AFTER current_stage;

CREATE TABLE IF NOT EXISTS case_stage_history (
  id INT NOT NULL AUTO_INCREMENT,
  organization_id INT NOT NULL,
  case_id INT NOT NULL,
  old_stage_id INT NULL,
  new_stage_id INT NOT NULL,
  remarks TEXT NULL,
  supporting_document_reference VARCHAR(2048) NULL,
  changed_by INT NOT NULL,
  changed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_case_stage_history_org_case_date (organization_id, case_id, changed_at, id),
  KEY idx_case_stage_history_old_stage (organization_id, old_stage_id),
  KEY idx_case_stage_history_new_stage (organization_id, new_stage_id),
  CONSTRAINT fk_case_stage_history_case
    FOREIGN KEY (organization_id, case_id) REFERENCES cases (organization_id, id)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_case_stage_history_old_stage
    FOREIGN KEY (organization_id, old_stage_id) REFERENCES case_stages (organization_id, id)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_case_stage_history_new_stage
    FOREIGN KEY (organization_id, new_stage_id) REFERENCES case_stages (organization_id, id)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_case_stage_history_actor
    FOREIGN KEY (changed_by) REFERENCES `user` (id)
    ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS case_status_history (
  id INT NOT NULL AUTO_INCREMENT,
  organization_id INT NOT NULL,
  case_id INT NOT NULL,
  old_status ENUM('ACTIVE','ON_HOLD','CLOSED','ARCHIVED') NULL,
  new_status ENUM('ACTIVE','ON_HOLD','CLOSED','ARCHIVED') NOT NULL,
  remarks TEXT NULL,
  changed_by INT NOT NULL,
  changed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_case_status_history_org_case_date (organization_id, case_id, changed_at, id),
  CONSTRAINT fk_case_status_history_case
    FOREIGN KEY (organization_id, case_id) REFERENCES cases (organization_id, id)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_case_status_history_actor
    FOREIGN KEY (changed_by) REFERENCES `user` (id)
    ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO case_stages (organization_id, case_type, stage_name, stage_order)
SELECT DISTINCT organization_id, case_type, current_stage, 0
FROM cases
WHERE current_stage IS NOT NULL AND TRIM(current_stage) <> '';

-- Preserve legacy stage changes already captured in case_activity.
INSERT IGNORE INTO case_stages (organization_id, case_type, stage_name, stage_order)
SELECT DISTINCT c.organization_id, c.case_type, TRIM(JSON_UNQUOTE(JSON_EXTRACT(a.details, '$.from'))), 0
FROM case_activity a
JOIN cases c ON c.organization_id = a.organization_id AND c.id = a.case_id
WHERE a.action = 'STAGE_CHANGED'
  AND JSON_UNQUOTE(JSON_EXTRACT(a.details, '$.from')) IS NOT NULL
  AND TRIM(JSON_UNQUOTE(JSON_EXTRACT(a.details, '$.from'))) <> '';

INSERT IGNORE INTO case_stages (organization_id, case_type, stage_name, stage_order)
SELECT DISTINCT c.organization_id, c.case_type, TRIM(JSON_UNQUOTE(JSON_EXTRACT(a.details, '$.to'))), 0
FROM case_activity a
JOIN cases c ON c.organization_id = a.organization_id AND c.id = a.case_id
WHERE a.action = 'STAGE_CHANGED'
  AND JSON_UNQUOTE(JSON_EXTRACT(a.details, '$.to')) IS NOT NULL
  AND TRIM(JSON_UNQUOTE(JSON_EXTRACT(a.details, '$.to'))) <> '';

INSERT INTO case_stage_history
  (organization_id, case_id, old_stage_id, new_stage_id, remarks, changed_by, changed_at)
SELECT a.organization_id, a.case_id, old_stage.id, new_stage.id,
       JSON_UNQUOTE(JSON_EXTRACT(a.details, '$.remarks')), a.actor_user_id, a.created_at
FROM case_activity a
JOIN cases c ON c.organization_id = a.organization_id AND c.id = a.case_id
LEFT JOIN case_stages old_stage
  ON old_stage.organization_id = a.organization_id
 AND old_stage.case_type = c.case_type
 AND old_stage.stage_name = TRIM(JSON_UNQUOTE(JSON_EXTRACT(a.details, '$.from')))
JOIN case_stages new_stage
  ON new_stage.organization_id = a.organization_id
 AND new_stage.case_type = c.case_type
 AND new_stage.stage_name = TRIM(JSON_UNQUOTE(JSON_EXTRACT(a.details, '$.to')))
WHERE a.action = 'STAGE_CHANGED';

INSERT INTO case_status_history
  (organization_id, case_id, old_status, new_status, remarks, changed_by, changed_at)
SELECT a.organization_id, a.case_id,
       JSON_UNQUOTE(JSON_EXTRACT(a.details, '$.from')),
       JSON_UNQUOTE(JSON_EXTRACT(a.details, '$.to')),
       JSON_UNQUOTE(JSON_EXTRACT(a.details, '$.remarks')), a.actor_user_id, a.created_at
FROM case_activity a
WHERE a.action IN ('STATUS_CHANGED', 'ARCHIVED')
  AND JSON_UNQUOTE(JSON_EXTRACT(a.details, '$.to')) IN ('ACTIVE', 'ON_HOLD', 'CLOSED', 'ARCHIVED');

UPDATE cases c
JOIN case_stages s
  ON s.organization_id = c.organization_id
 AND s.case_type = c.case_type
 AND s.stage_name = c.current_stage
SET c.current_stage_id = s.id
WHERE c.current_stage_id IS NULL;

ALTER TABLE cases
  ADD CONSTRAINT fk_cases_current_stage
    FOREIGN KEY (organization_id, current_stage_id) REFERENCES case_stages (organization_id, id)
    ON UPDATE RESTRICT ON DELETE RESTRICT;

INSERT INTO case_stage_history
  (organization_id, case_id, old_stage_id, new_stage_id, remarks, changed_by, changed_at)
SELECT c.organization_id, c.id, NULL, c.current_stage_id,
       'Initial stage recorded during stage history setup.', c.created_by_user_id, c.created_at
FROM cases c
WHERE c.current_stage_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM case_stage_history h
    WHERE h.organization_id = c.organization_id AND h.case_id = c.id AND h.old_stage_id IS NULL
  );

INSERT INTO case_status_history
  (organization_id, case_id, old_status, new_status, remarks, changed_by, changed_at)
SELECT c.organization_id, c.id, NULL, c.status,
       'Initial status recorded during status history setup.', c.created_by_user_id, c.created_at
FROM cases c
WHERE NOT EXISTS (
  SELECT 1 FROM case_status_history h
  WHERE h.organization_id = c.organization_id AND h.case_id = c.id AND h.old_status IS NULL
);
