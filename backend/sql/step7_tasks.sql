-- Step 7: Tasks, comments, history, and email reminders.
-- due_at and remind_at are stored as UTC in DATETIME columns.

CREATE TABLE IF NOT EXISTS tasks (
  id INT NOT NULL AUTO_INCREMENT,
  organization_id INT NOT NULL,
  case_id INT NOT NULL,
  hearing_id INT DEFAULT NULL,
  title VARCHAR(200) NOT NULL,
  description TEXT DEFAULT NULL,
  assigned_to INT NOT NULL,
  priority ENUM('LOW', 'MEDIUM', 'HIGH', 'URGENT') NOT NULL DEFAULT 'MEDIUM',
  status ENUM('PENDING', 'IN_PROGRESS', 'UNDER_REVIEW', 'COMPLETED', 'ON_HOLD', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
  start_date DATE DEFAULT NULL,
  due_at DATETIME NOT NULL,
  reminder_minutes INT DEFAULT NULL,
  completed_at DATETIME DEFAULT NULL,
  created_by INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_tasks_organization_id (organization_id, id),
  KEY idx_tasks_org_status_due (organization_id, status, due_at),
  KEY idx_tasks_org_assignee_status (organization_id, assigned_to, status, due_at),
  KEY idx_tasks_org_case_due (organization_id, case_id, due_at),
  CONSTRAINT fk_tasks_case FOREIGN KEY (organization_id, case_id)
    REFERENCES cases (organization_id, id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_tasks_hearing FOREIGN KEY (organization_id, hearing_id)
    REFERENCES hearings (organization_id, id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_tasks_assignee FOREIGN KEY (organization_id, assigned_to)
    REFERENCES organization_member (organization_id, user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_tasks_created_by FOREIGN KEY (created_by)
    REFERENCES `user` (id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS task_comments (
  id INT NOT NULL AUTO_INCREMENT,
  organization_id INT NOT NULL,
  task_id INT NOT NULL,
  user_id INT NOT NULL,
  comment TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_task_comments_org_task_time (organization_id, task_id, created_at),
  CONSTRAINT fk_task_comments_task FOREIGN KEY (organization_id, task_id)
    REFERENCES tasks (organization_id, id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_task_comments_user FOREIGN KEY (user_id)
    REFERENCES `user` (id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS task_history (
  id INT NOT NULL AUTO_INCREMENT,
  organization_id INT NOT NULL,
  task_id INT NOT NULL,
  action ENUM('CREATED', 'UPDATED', 'STATUS_CHANGED', 'REASSIGNED', 'DEADLINE_CHANGED', 'COMMENTED') NOT NULL,
  old_values JSON DEFAULT NULL,
  new_values JSON DEFAULT NULL,
  changed_by INT NOT NULL,
  changed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_task_history_org_task_time (organization_id, task_id, changed_at),
  CONSTRAINT fk_task_history_task FOREIGN KEY (organization_id, task_id)
    REFERENCES tasks (organization_id, id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_task_history_user FOREIGN KEY (changed_by)
    REFERENCES `user` (id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS task_reminders (
  id INT NOT NULL AUTO_INCREMENT,
  organization_id INT NOT NULL,
  task_id INT NOT NULL,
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
  KEY idx_task_reminders_due (status, remind_at),
  CONSTRAINT fk_task_reminders_task FOREIGN KEY (organization_id, task_id)
    REFERENCES tasks (organization_id, id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_task_reminders_user FOREIGN KEY (user_id)
    REFERENCES `user` (id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
