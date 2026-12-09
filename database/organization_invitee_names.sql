-- Run this in MySQL Workbench after the organization invitation schema exists.
-- It stores the invitee's entered name while the invitation is pending.

ALTER TABLE organization_member
  ADD COLUMN invite_first_name VARCHAR(100) NULL AFTER invite_email,
  ADD COLUMN invite_last_name VARCHAR(100) NULL AFTER invite_first_name;
