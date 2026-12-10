-- Run in MySQL Workbench after the organization, user, organization_member,
-- and clients tables have been created.
-- Case numbers are unique inside each organization. Case IDs shown in the UI
-- are generated from the numeric primary key (for example CASE-000123).

CREATE TABLE IF NOT EXISTS cases (
  id INT NOT NULL AUTO_INCREMENT,
  organization_id INT NOT NULL,
  client_id INT NOT NULL,
  case_number VARCHAR(100) NOT NULL,
  case_title VARCHAR(250) NOT NULL,
  case_type VARCHAR(100) NOT NULL,
  assessment_year CHAR(7) NOT NULL,
  authority VARCHAR(200) NOT NULL,
  authority_reference VARCHAR(120) NULL,
  current_stage VARCHAR(100) NOT NULL,
  assigned_to_user_id INT NOT NULL,
  priority ENUM('LOW', 'MEDIUM', 'HIGH') NOT NULL DEFAULT 'MEDIUM',
  description TEXT NULL,
  status ENUM('ACTIVE', 'ON_HOLD', 'CLOSED', 'ARCHIVED') NOT NULL DEFAULT 'ACTIVE',
  created_by_user_id INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_cases_organization_id (organization_id, id),
  UNIQUE KEY uq_cases_organization_case_number (organization_id, case_number),
  KEY idx_cases_organization_status (organization_id, status),
  KEY idx_cases_organization_client (organization_id, client_id),
  KEY idx_cases_organization_assignee (organization_id, assigned_to_user_id),
  KEY idx_cases_organization_type_stage (organization_id, case_type, current_stage),
  CONSTRAINT fk_cases_client
    FOREIGN KEY (organization_id, client_id) REFERENCES clients (organization_id, id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_cases_assignee
    FOREIGN KEY (organization_id, assigned_to_user_id) REFERENCES organization_member (organization_id, user_id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_cases_created_by
    FOREIGN KEY (created_by_user_id) REFERENCES `user` (id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS case_activity (
  id INT NOT NULL AUTO_INCREMENT,
  organization_id INT NOT NULL,
  case_id INT NOT NULL,
  actor_user_id INT NOT NULL,
  action ENUM('CREATED', 'UPDATED', 'STAGE_CHANGED', 'STATUS_CHANGED', 'ARCHIVED') NOT NULL,
  details JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_case_activity_timeline (organization_id, case_id, created_at),
  CONSTRAINT fk_case_activity_case
    FOREIGN KEY (organization_id, case_id) REFERENCES cases (organization_id, id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_case_activity_actor
    FOREIGN KEY (actor_user_id) REFERENCES `user` (id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
