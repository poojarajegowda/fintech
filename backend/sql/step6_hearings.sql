-- Step 6: Hearings, hearing history, and email reminders.
-- hearing_datetime and remind_at are stored as UTC in DATETIME columns.

CREATE TABLE IF NOT EXISTS organization_settings (
  organization_id INT NOT NULL,
  timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (organization_id),
  CONSTRAINT fk_organization_settings_organization FOREIGN KEY (organization_id)
    REFERENCES organization (id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO organization_settings (organization_id, timezone)
SELECT id, 'Asia/Kolkata' FROM organization;

CREATE TABLE IF NOT EXISTS hearings (
  id INT NOT NULL AUTO_INCREMENT,
  organization_id INT NOT NULL,
  case_id INT NOT NULL,
  title VARCHAR(200) NOT NULL,
  hearing_datetime DATETIME NOT NULL,
  authority VARCHAR(200) DEFAULT NULL,
  hearing_mode ENUM('ONLINE', 'OFFLINE') NOT NULL DEFAULT 'OFFLINE',
  location VARCHAR(500) DEFAULT NULL,
  meeting_link VARCHAR(1000) DEFAULT NULL,
  assigned_to INT NOT NULL,
  reminder_minutes INT DEFAULT NULL,
  instructions TEXT DEFAULT NULL,
  outcome TEXT DEFAULT NULL,
  remarks TEXT DEFAULT NULL,
  additional_information TEXT DEFAULT NULL,
  required_documents TEXT DEFAULT NULL,
  submission_deadline DATETIME DEFAULT NULL,
  status ENUM('SCHEDULED', 'COMPLETED', 'ADJOURNED', 'CANCELLED') NOT NULL DEFAULT 'SCHEDULED',
  completed_at DATETIME DEFAULT NULL,
  created_by INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_hearings_organization_id (organization_id, id),
  KEY idx_hearings_org_datetime_status (organization_id, hearing_datetime, status),
  KEY idx_hearings_org_case_datetime (organization_id, case_id, hearing_datetime),
  KEY idx_hearings_org_assignee_datetime (organization_id, assigned_to, hearing_datetime),
  CONSTRAINT fk_hearings_case FOREIGN KEY (organization_id, case_id)
    REFERENCES cases (organization_id, id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_hearings_assignee FOREIGN KEY (organization_id, assigned_to)
    REFERENCES organization_member (organization_id, user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_hearings_created_by FOREIGN KEY (created_by)
    REFERENCES `user` (id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hearing_history (
  id INT NOT NULL AUTO_INCREMENT,
  organization_id INT NOT NULL,
  hearing_id INT NOT NULL,
  action ENUM('CREATED', 'UPDATED', 'RESCHEDULED', 'COMPLETED', 'ADJOURNED', 'CANCELLED') NOT NULL,
  old_values JSON DEFAULT NULL,
  new_values JSON DEFAULT NULL,
  remarks TEXT DEFAULT NULL,
  changed_by INT NOT NULL,
  changed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_hearing_history_org_hearing_time (organization_id, hearing_id, changed_at),
  CONSTRAINT fk_hearing_history_hearing FOREIGN KEY (organization_id, hearing_id)
    REFERENCES hearings (organization_id, id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_hearing_history_user FOREIGN KEY (changed_by)
    REFERENCES `user` (id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hearing_reminders (
  id INT NOT NULL AUTO_INCREMENT,
  organization_id INT NOT NULL,
  hearing_id INT NOT NULL,
  user_id INT NOT NULL,
  remind_at DATETIME NOT NULL,
  channel ENUM('EMAIL', 'IN_APP') NOT NULL DEFAULT 'EMAIL',
  status ENUM('PENDING', 'PROCESSING', 'SENT', 'FAILED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
  attempt_count INT NOT NULL DEFAULT 0,
  last_error VARCHAR(1000) DEFAULT NULL,
  sent_at DATETIME DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_hearing_reminders_due (status, remind_at),
  CONSTRAINT fk_hearing_reminders_hearing FOREIGN KEY (organization_id, hearing_id)
    REFERENCES hearings (organization_id, id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_hearing_reminders_user FOREIGN KEY (user_id)
    REFERENCES `user` (id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
