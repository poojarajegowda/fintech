-- Apply once before deploying the workspace API. Existing firms remain shared.
ALTER TABLE organization
  ADD COLUMN personal_user_id BIGINT UNSIGNED NULL,
  ADD UNIQUE KEY uq_personal_workspace (personal_user_id);
