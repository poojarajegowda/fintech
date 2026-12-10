-- Run after the organization, user, organization_member and cases tables exist.
-- This normalizes each case's current team and retains every change for accountability.

CREATE TABLE IF NOT EXISTS case_assignments (
  id INT NOT NULL AUTO_INCREMENT,
  organization_id INT NOT NULL,
  case_id INT NOT NULL,
  user_id INT NOT NULL,
  assignment_role ENUM('PRIMARY', 'SUPPORTING') NOT NULL,
  assigned_by INT NOT NULL,
  assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  removed_at TIMESTAMP NULL,
  active_user_id INT GENERATED ALWAYS AS (CASE WHEN is_active = 1 THEN user_id ELSE NULL END) STORED,
  active_primary_case_id INT GENERATED ALWAYS AS (CASE WHEN is_active = 1 AND assignment_role = 'PRIMARY' THEN case_id ELSE NULL END) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY uq_case_assignments_active_user (organization_id, case_id, active_user_id),
  UNIQUE KEY uq_case_assignments_active_primary (organization_id, active_primary_case_id),
  KEY idx_case_assignments_user_active (organization_id, user_id, is_active),
  KEY idx_case_assignments_case_role_active (organization_id, case_id, assignment_role, is_active),
  CONSTRAINT fk_case_assignments_case
    FOREIGN KEY (organization_id, case_id) REFERENCES cases (organization_id, id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_case_assignments_user
    FOREIGN KEY (user_id) REFERENCES `user` (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_case_assignments_assigned_by
    FOREIGN KEY (assigned_by) REFERENCES `user` (id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS case_assignment_history (
  id INT NOT NULL AUTO_INCREMENT,
  organization_id INT NOT NULL,
  case_id INT NOT NULL,
  user_id INT NOT NULL,
  action ENUM('ASSIGNED', 'REMOVED', 'ROLE_CHANGED') NOT NULL,
  old_role ENUM('PRIMARY', 'SUPPORTING') NULL,
  new_role ENUM('PRIMARY', 'SUPPORTING') NULL,
  changed_by INT NOT NULL,
  changed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_case_assignment_history_timeline (organization_id, case_id, changed_at, id),
  CONSTRAINT fk_case_assignment_history_case
    FOREIGN KEY (organization_id, case_id) REFERENCES cases (organization_id, id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_case_assignment_history_user
    FOREIGN KEY (user_id) REFERENCES `user` (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_case_assignment_history_actor
    FOREIGN KEY (changed_by) REFERENCES `user` (id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Migrate existing primary assignments from cases.assigned_to_user_id.
INSERT INTO case_assignments
  (organization_id, case_id, user_id, assignment_role, assigned_by, assigned_at)
SELECT c.organization_id, c.id, c.assigned_to_user_id, 'PRIMARY', c.created_by_user_id, c.created_at
FROM cases c
WHERE NOT EXISTS (
  SELECT 1 FROM case_assignments ca
  WHERE ca.organization_id = c.organization_id AND ca.case_id = c.id AND ca.is_active = 1
);

INSERT INTO case_assignment_history
  (organization_id, case_id, user_id, action, new_role, changed_by, changed_at)
SELECT ca.organization_id, ca.case_id, ca.user_id, 'ASSIGNED', ca.assignment_role, ca.assigned_by, ca.assigned_at
FROM case_assignments ca
WHERE NOT EXISTS (
  SELECT 1 FROM case_assignment_history h
  WHERE h.organization_id = ca.organization_id AND h.case_id = ca.case_id
    AND h.user_id = ca.user_id AND h.action = 'ASSIGNED'
);
