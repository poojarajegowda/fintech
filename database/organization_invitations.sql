-- Run this after database/organization_management.sql has been applied.
-- In MySQL Workbench, select the application schema before running this script.

-- Membership rows now also hold pending email invitations. Keep existing
-- memberships as active and backfill their email addresses below.
ALTER TABLE organization_member
  ADD KEY idx_organization_member_organization (organization_id);

ALTER TABLE organization_member
  DROP PRIMARY KEY,
  MODIFY COLUMN user_id INT NULL;

ALTER TABLE organization_member
  ADD COLUMN id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY FIRST,
  ADD COLUMN invite_email VARCHAR(254) NULL AFTER user_id,
  ADD COLUMN status ENUM('pending', 'active', 'revoked') NOT NULL DEFAULT 'active',
  ADD COLUMN invitation_token_hash CHAR(64) NULL,
  ADD COLUMN invitation_expires_at DATETIME NULL,
  ADD COLUMN accepted_at DATETIME NULL;

UPDATE organization_member AS om
JOIN `user` AS u ON u.id = om.user_id
SET om.invite_email = LOWER(u.email),
    om.status = 'active',
    om.accepted_at = om.created_at;

ALTER TABLE organization_member
  ADD UNIQUE KEY uq_organization_member_user (organization_id, user_id),
  ADD UNIQUE KEY uq_organization_member_email (organization_id, invite_email),
  ADD UNIQUE KEY uq_organization_member_invitation_token (invitation_token_hash);
