-- In MySQL Workbench, select your application schema before running this script.
-- It expects the existing `user` table with an INT primary key named `id`.

CREATE TABLE IF NOT EXISTS organization (
  id INT NOT NULL AUTO_INCREMENT,
  name VARCHAR(150) NOT NULL,
  created_by_user_id INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_organization_created_by (created_by_user_id),
  CONSTRAINT fk_organization_creator
    FOREIGN KEY (created_by_user_id) REFERENCES `user` (id)
    ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS organization_member (
  organization_id INT NOT NULL,
  user_id INT NOT NULL,
  role ENUM('owner', 'admin', 'member') NOT NULL DEFAULT 'member',
  added_by_user_id INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (organization_id, user_id),
  KEY idx_organization_member_user (user_id),
  KEY idx_organization_member_added_by (added_by_user_id),
  CONSTRAINT fk_organization_member_organization
    FOREIGN KEY (organization_id) REFERENCES organization (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_organization_member_user
    FOREIGN KEY (user_id) REFERENCES `user` (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_organization_member_added_by
    FOREIGN KEY (added_by_user_id) REFERENCES `user` (id)
    ON DELETE RESTRICT
) ENGINE=InnoDB;
