-- Run in MySQL Workbench after the existing `user` table is available.
-- Keep the ID column types below aligned with `user.id` in your database.

CREATE TABLE IF NOT EXISTS organization (
  id INT NOT NULL AUTO_INCREMENT,
  name VARCHAR(150) NOT NULL,
  created_by_user_id INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_organization_created_by (created_by_user_id),
  CONSTRAINT fk_organization_created_by
    FOREIGN KEY (created_by_user_id) REFERENCES `user` (id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS organization_member (
  id INT NOT NULL AUTO_INCREMENT,
  organization_id INT NOT NULL,
  user_id INT NOT NULL,
  invite_email VARCHAR(254) NOT NULL,
  role ENUM('owner', 'admin', 'member') NOT NULL DEFAULT 'member',
  status ENUM('active', 'pending', 'revoked') NOT NULL DEFAULT 'active',
  added_by_user_id INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_organization_member (organization_id, user_id),
  KEY idx_organization_member_user (user_id),
  CONSTRAINT fk_organization_member_organization
    FOREIGN KEY (organization_id) REFERENCES organization (id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_organization_member_user
    FOREIGN KEY (user_id) REFERENCES `user` (id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_organization_member_added_by
    FOREIGN KEY (added_by_user_id) REFERENCES `user` (id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
