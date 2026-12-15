-- Apply after Step 9. MySQL 8 / InnoDB.
CREATE TABLE IF NOT EXISTS invoice_sequences (
  organization_id INT NOT NULL,
  financial_year INT NOT NULL,
  last_number INT NOT NULL DEFAULT 0,
  PRIMARY KEY (organization_id, financial_year),
  CONSTRAINT fk_invoice_seq_org FOREIGN KEY (organization_id) REFERENCES organization(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS invoices (
  id INT NOT NULL AUTO_INCREMENT,
  organization_id INT NOT NULL,
  client_id INT NOT NULL,
  case_id INT NULL,
  case_stage_id INT NULL,
  engagement_id INT NULL,
  quotation_version_id INT NULL,
  invoice_number VARCHAR(50) NULL,
  financial_year INT NOT NULL,
  invoice_date DATE NOT NULL,
  due_date DATE NOT NULL,
  billing_details BLOB NOT NULL,
  subtotal DECIMAL(14,2) NOT NULL,
  discount_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  cgst_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  sgst_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  igst_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  total_amount DECIMAL(14,2) NOT NULL,
  tax_mode ENUM('NONE','INTRA','INTER') NOT NULL DEFAULT 'NONE',
  lifecycle_status ENUM('DRAFT','ISSUED','CANCELLED') NOT NULL DEFAULT 'DRAFT',
  sent_at DATETIME NULL,
  payment_terms TEXT NULL,
  notes TEXT NULL,
  created_by INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_invoices_org_id (organization_id,id),
  UNIQUE KEY uq_invoice_number (organization_id,financial_year,invoice_number),
  KEY idx_invoice_client (organization_id,client_id),
  KEY idx_invoice_case (organization_id,case_id),
  KEY idx_invoice_due (organization_id,lifecycle_status,due_date),
  KEY idx_invoice_quote (quotation_version_id),
  CONSTRAINT fk_invoice_org FOREIGN KEY (organization_id) REFERENCES organization(id),
  CONSTRAINT fk_invoice_client FOREIGN KEY (organization_id,client_id) REFERENCES clients(organization_id,id),
  CONSTRAINT fk_invoice_case FOREIGN KEY (organization_id,case_id) REFERENCES cases(organization_id,id),
  CONSTRAINT fk_invoice_stage FOREIGN KEY (case_stage_id) REFERENCES case_stages(id),
  CONSTRAINT fk_invoice_engagement FOREIGN KEY (engagement_id) REFERENCES engagements(id),
  CONSTRAINT fk_invoice_quote FOREIGN KEY (quotation_version_id) REFERENCES quotation_versions(id),
  CONSTRAINT fk_invoice_creator FOREIGN KEY (created_by) REFERENCES `user`(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS invoice_items (
  id INT NOT NULL AUTO_INCREMENT,
  invoice_id INT NOT NULL,
  quotation_item_id INT NULL,
  service_name VARCHAR(180) NOT NULL,
  sac_code VARCHAR(20) NULL,
  quantity DECIMAL(10,2) NOT NULL,
  unit_price DECIMAL(14,2) NOT NULL,
  discount_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  tax_rate DECIMAL(5,2) NOT NULL DEFAULT 0,
  tax_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  total_amount DECIMAL(14,2) NOT NULL,
  PRIMARY KEY (id),
  KEY idx_invoice_items_invoice (invoice_id),
  CONSTRAINT fk_invoice_item_invoice FOREIGN KEY (invoice_id) REFERENCES invoices(id),
  CONSTRAINT fk_invoice_item_quote FOREIGN KEY (quotation_item_id) REFERENCES quotation_items(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payments (
  id INT NOT NULL AUTO_INCREMENT,
  organization_id INT NOT NULL,
  invoice_id INT NOT NULL,
  payment_amount DECIMAL(14,2) NOT NULL,
  payment_date DATE NOT NULL,
  payment_method ENUM('UPI','BANK_TRANSFER','CASH','CHEQUE','OTHER') NOT NULL,
  transaction_reference VARCHAR(180) NULL,
  status ENUM('RECORDED','REVERSED') NOT NULL DEFAULT 'RECORDED',
  remarks TEXT NULL,
  reversal_reason TEXT NULL,
  reversed_by INT NULL,
  reversed_at DATETIME NULL,
  recorded_by INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_payments_invoice (organization_id,invoice_id,status),
  CONSTRAINT fk_payment_invoice FOREIGN KEY (organization_id,invoice_id) REFERENCES invoices(organization_id,id),
  CONSTRAINT fk_payment_recorder FOREIGN KEY (recorded_by) REFERENCES `user`(id),
  CONSTRAINT fk_payment_reverser FOREIGN KEY (reversed_by) REFERENCES `user`(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS invoice_activity_logs (
  id INT NOT NULL AUTO_INCREMENT,
  invoice_id INT NOT NULL,
  action VARCHAR(40) NOT NULL,
  old_values JSON NULL,
  new_values JSON NULL,
  performed_by INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_invoice_activity (invoice_id,created_at),
  CONSTRAINT fk_invoice_activity_invoice FOREIGN KEY (invoice_id) REFERENCES invoices(id),
  CONSTRAINT fk_invoice_activity_user FOREIGN KEY (performed_by) REFERENCES `user`(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS invoice_reminders (
  id INT NOT NULL AUTO_INCREMENT,
  organization_id INT NOT NULL,
  invoice_id INT NOT NULL,
  remind_at DATETIME NOT NULL,
  status ENUM('PENDING','PROCESSING','SENT','FAILED','CANCELLED') NOT NULL DEFAULT 'PENDING',
  attempt_count INT NOT NULL DEFAULT 0,
  last_error VARCHAR(500) NULL,
  sent_at DATETIME NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_invoice_reminder_time (invoice_id,remind_at),
  KEY idx_invoice_reminder_due (status,remind_at),
  CONSTRAINT fk_invoice_reminder_invoice FOREIGN KEY (organization_id,invoice_id) REFERENCES invoices(organization_id,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
