-- Apply once before deploying the workspace access changes.
ALTER TABLE organization_member ADD COLUMN permissions JSON NULL;

CREATE TABLE organization_permission_history (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  organization_id INT NOT NULL,
  membership_id INT NOT NULL,
  changed_by INT NOT NULL,
  old_permissions JSON,
  new_permissions JSON NOT NULL,
  changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX by_workspace (organization_id, membership_id, changed_at)
) ENGINE=InnoDB;
