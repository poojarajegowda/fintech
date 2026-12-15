-- Apply after Step 10. MySQL 8 / InnoDB.
CREATE TABLE IF NOT EXISTS notifications (
  id BIGINT NOT NULL AUTO_INCREMENT,
  organization_id INT NOT NULL,
  recipient_id INT NOT NULL,
  actor_id INT NULL,
  outbox_id BIGINT NOT NULL,
  notification_type VARCHAR(50) NOT NULL,
  title VARCHAR(180) NOT NULL,
  message VARCHAR(500) NOT NULL,
  entity_type VARCHAR(30) NOT NULL,
  entity_id INT NOT NULL,
  case_id INT NULL,
  in_app_enabled TINYINT NOT NULL DEFAULT 1,
  is_read TINYINT NOT NULL DEFAULT 0,
  read_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_notification_event_recipient (outbox_id,recipient_id),
  KEY idx_notification_inbox (organization_id,recipient_id,in_app_enabled,is_read,created_at),
  CONSTRAINT fk_notification_org FOREIGN KEY (organization_id) REFERENCES organization(id),
  CONSTRAINT fk_notification_recipient FOREIGN KEY (recipient_id) REFERENCES `user`(id),
  CONSTRAINT fk_notification_actor FOREIGN KEY (actor_id) REFERENCES `user`(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notification_preferences (
  id INT NOT NULL AUTO_INCREMENT,
  organization_id INT NOT NULL,
  user_id INT NOT NULL,
  notification_type VARCHAR(50) NOT NULL,
  in_app_enabled TINYINT NOT NULL DEFAULT 1,
  email_enabled TINYINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_notification_preference (organization_id,user_id,notification_type),
  CONSTRAINT fk_notification_pref_org FOREIGN KEY (organization_id) REFERENCES organization(id),
  CONSTRAINT fk_notification_pref_user FOREIGN KEY (user_id) REFERENCES `user`(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notification_outbox (
  id BIGINT NOT NULL AUTO_INCREMENT,
  organization_id INT NOT NULL,
  event_type VARCHAR(50) NOT NULL,
  dedupe_key VARCHAR(190) NOT NULL,
  payload JSON NOT NULL,
  status ENUM('PENDING','PROCESSING','COMPLETED','FAILED') NOT NULL DEFAULT 'PENDING',
  retry_count INT NOT NULL DEFAULT 0,
  next_retry_at DATETIME NULL,
  processing_at DATETIME NULL,
  processed_at DATETIME NULL,
  last_error VARCHAR(500) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_notification_outbox_key (organization_id,dedupe_key),
  KEY idx_notification_outbox_pending (status,next_retry_at,id),
  CONSTRAINT fk_notification_outbox_org FOREIGN KEY (organization_id) REFERENCES organization(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
