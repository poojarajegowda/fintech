ALTER TABLE `user`
  ADD COLUMN password_reset_token_hash CHAR(64) NULL,
  ADD COLUMN password_reset_expires_at DATETIME NULL,
  ADD COLUMN password_reset_requested_at DATETIME NULL,
  ADD COLUMN auth_version INT NOT NULL DEFAULT 0,
  ADD UNIQUE KEY uq_user_password_reset_token_hash (password_reset_token_hash);
