-- Run once before deploying the onboarding API.
ALTER TABLE organization ADD COLUMN is_personal BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE `user` ADD COLUMN onboarded_at DATETIME NULL;

-- Preserve existing verified accounts and any existing memberships.
UPDATE `user` u SET onboarded_at = UTC_TIMESTAMP()
WHERE u.id > 0 AND (u.email_verified = 1 OR EXISTS (
  SELECT 1 FROM organization_member m WHERE m.user_id = u.id AND m.status = 'active'
));
