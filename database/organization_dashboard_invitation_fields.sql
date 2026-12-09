-- Run the whole script in MySQL Workbench after selecting the application schema.
-- Existing organization and organization_member tables are required.
-- Each change is conditional, so rerunning the script will skip existing columns/indexes.

SET @org_dashboard_schema = DATABASE();

-- Add a row ID if this table still uses (organization_id, user_id) as its primary key.
SET @org_dashboard_sql = IF(
  (SELECT COUNT(*) FROM information_schema.columns
   WHERE table_schema = @org_dashboard_schema
     AND table_name = 'organization_member' AND column_name = 'id') = 0,
  'ALTER TABLE organization_member DROP PRIMARY KEY, ADD COLUMN id INT NOT NULL AUTO_INCREMENT PRIMARY KEY FIRST',
  'SELECT 1'
);
PREPARE org_dashboard_stmt FROM @org_dashboard_sql;
EXECUTE org_dashboard_stmt;
DEALLOCATE PREPARE org_dashboard_stmt;

-- Pending invitations have no user_id until their recipient accepts.
SET @org_dashboard_sql = IF(
  (SELECT COUNT(*) FROM information_schema.columns
   WHERE table_schema = @org_dashboard_schema
     AND table_name = 'organization_member' AND column_name = 'user_id' AND is_nullable = 'NO') > 0,
  'ALTER TABLE organization_member MODIFY COLUMN user_id INT NULL',
  'SELECT 1'
);
PREPARE org_dashboard_stmt FROM @org_dashboard_sql;
EXECUTE org_dashboard_stmt;
DEALLOCATE PREPARE org_dashboard_stmt;

SET @org_dashboard_sql = IF(
  (SELECT COUNT(*) FROM information_schema.columns
   WHERE table_schema = @org_dashboard_schema
     AND table_name = 'organization_member' AND column_name = 'invite_email') = 0,
  'ALTER TABLE organization_member ADD COLUMN invite_email VARCHAR(254) NULL AFTER user_id',
  'SELECT 1'
);
PREPARE org_dashboard_stmt FROM @org_dashboard_sql;
EXECUTE org_dashboard_stmt;
DEALLOCATE PREPARE org_dashboard_stmt;

SET @org_dashboard_sql = IF(
  (SELECT COUNT(*) FROM information_schema.columns
   WHERE table_schema = @org_dashboard_schema
     AND table_name = 'organization_member' AND column_name = 'status') = 0,
  'ALTER TABLE organization_member ADD COLUMN status ENUM(''active'', ''pending'', ''revoked'') NOT NULL DEFAULT ''active''',
  'SELECT 1'
);
PREPARE org_dashboard_stmt FROM @org_dashboard_sql;
EXECUTE org_dashboard_stmt;
DEALLOCATE PREPARE org_dashboard_stmt;

-- Backfill emails on existing memberships before enforcing per-organization uniqueness.
UPDATE organization_member AS om
INNER JOIN `user` AS u ON u.id = om.user_id
SET om.invite_email = LOWER(u.email)
WHERE om.invite_email IS NULL OR om.invite_email = '';

SET @org_dashboard_sql = IF(
  (SELECT COUNT(*) FROM information_schema.statistics
   WHERE table_schema = @org_dashboard_schema
     AND table_name = 'organization_member' AND index_name = 'uq_organization_member_user') = 0,
  'ALTER TABLE organization_member ADD UNIQUE KEY uq_organization_member_user (organization_id, user_id)',
  'SELECT 1'
);
PREPARE org_dashboard_stmt FROM @org_dashboard_sql;
EXECUTE org_dashboard_stmt;
DEALLOCATE PREPARE org_dashboard_stmt;

SET @org_dashboard_sql = IF(
  (SELECT COUNT(*) FROM information_schema.columns
   WHERE table_schema = @org_dashboard_schema
     AND table_name = 'organization_member' AND column_name = 'invite_first_name') = 0,
  'ALTER TABLE organization_member ADD COLUMN invite_first_name VARCHAR(100) NULL AFTER invite_email',
  'SELECT 1'
);
PREPARE org_dashboard_stmt FROM @org_dashboard_sql;
EXECUTE org_dashboard_stmt;
DEALLOCATE PREPARE org_dashboard_stmt;

SET @org_dashboard_sql = IF(
  (SELECT COUNT(*) FROM information_schema.columns
   WHERE table_schema = @org_dashboard_schema
     AND table_name = 'organization_member' AND column_name = 'invite_last_name') = 0,
  'ALTER TABLE organization_member ADD COLUMN invite_last_name VARCHAR(100) NULL AFTER invite_first_name',
  'SELECT 1'
);
PREPARE org_dashboard_stmt FROM @org_dashboard_sql;
EXECUTE org_dashboard_stmt;
DEALLOCATE PREPARE org_dashboard_stmt;

SET @org_dashboard_sql = IF(
  (SELECT COUNT(*) FROM information_schema.columns
   WHERE table_schema = @org_dashboard_schema
     AND table_name = 'organization_member' AND column_name = 'invitation_token_hash') = 0,
  'ALTER TABLE organization_member ADD COLUMN invitation_token_hash CHAR(64) NULL',
  'SELECT 1'
);
PREPARE org_dashboard_stmt FROM @org_dashboard_sql;
EXECUTE org_dashboard_stmt;
DEALLOCATE PREPARE org_dashboard_stmt;

SET @org_dashboard_sql = IF(
  (SELECT COUNT(*) FROM information_schema.columns
   WHERE table_schema = @org_dashboard_schema
     AND table_name = 'organization_member' AND column_name = 'invitation_expires_at') = 0,
  'ALTER TABLE organization_member ADD COLUMN invitation_expires_at DATETIME NULL',
  'SELECT 1'
);
PREPARE org_dashboard_stmt FROM @org_dashboard_sql;
EXECUTE org_dashboard_stmt;
DEALLOCATE PREPARE org_dashboard_stmt;

SET @org_dashboard_sql = IF(
  (SELECT COUNT(*) FROM information_schema.columns
   WHERE table_schema = @org_dashboard_schema
     AND table_name = 'organization_member' AND column_name = 'accepted_at') = 0,
  'ALTER TABLE organization_member ADD COLUMN accepted_at DATETIME NULL',
  'SELECT 1'
);
PREPARE org_dashboard_stmt FROM @org_dashboard_sql;
EXECUTE org_dashboard_stmt;
DEALLOCATE PREPARE org_dashboard_stmt;

SET @org_dashboard_sql = IF(
  (SELECT COUNT(*) FROM information_schema.statistics
   WHERE table_schema = @org_dashboard_schema
     AND table_name = 'organization_member' AND index_name = 'uq_organization_member_invitation_token') = 0,
  'ALTER TABLE organization_member ADD UNIQUE KEY uq_organization_member_invitation_token (invitation_token_hash)',
  'SELECT 1'
);
PREPARE org_dashboard_stmt FROM @org_dashboard_sql;
EXECUTE org_dashboard_stmt;
DEALLOCATE PREPARE org_dashboard_stmt;

SET @org_dashboard_sql = IF(
  (SELECT COUNT(*) FROM information_schema.statistics
   WHERE table_schema = @org_dashboard_schema
     AND table_name = 'organization_member' AND index_name = 'uq_organization_member_email') = 0,
  'ALTER TABLE organization_member ADD UNIQUE KEY uq_organization_member_email (organization_id, invite_email)',
  'SELECT 1'
);
PREPARE org_dashboard_stmt FROM @org_dashboard_sql;
EXECUTE org_dashboard_stmt;
DEALLOCATE PREPARE org_dashboard_stmt;

SET @org_dashboard_sql = NULL;
