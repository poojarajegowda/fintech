CREATE TABLE IF NOT EXISTS quotation_sequences (
  organization_id INT NOT NULL,
  quotation_year SMALLINT NOT NULL,
  last_number INT NOT NULL DEFAULT 0,
  PRIMARY KEY (organization_id, quotation_year),
  CONSTRAINT fk_quote_sequence_org FOREIGN KEY (organization_id) REFERENCES organization(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quotations (
  id INT NOT NULL AUTO_INCREMENT,
  organization_id INT NOT NULL,
  client_id INT NOT NULL,
  case_id INT NULL,
  case_stage_id INT NULL,
  quotation_number VARCHAR(40) NOT NULL,
  status ENUM('DRAFT','SENT','ACCEPTED','REJECTED','CHANGES_REQUESTED','EXPIRED','CANCELLED') NOT NULL DEFAULT 'DRAFT',
  current_version_id INT NULL,
  created_by INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_quotations_org_id (organization_id,id),
  UNIQUE KEY uq_quotations_number (organization_id,quotation_number),
  KEY idx_quotations_case (organization_id,case_id,status),
  CONSTRAINT fk_quotations_org FOREIGN KEY (organization_id) REFERENCES organization(id),
  CONSTRAINT fk_quotations_client FOREIGN KEY (organization_id,client_id) REFERENCES clients(organization_id,id),
  CONSTRAINT fk_quotations_case FOREIGN KEY (organization_id,case_id) REFERENCES cases(organization_id,id),
  CONSTRAINT fk_quotations_stage FOREIGN KEY (case_stage_id) REFERENCES case_stages(id),
  CONSTRAINT fk_quotations_creator FOREIGN KEY (created_by) REFERENCES `user`(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quotation_versions (
  id INT NOT NULL AUTO_INCREMENT,
  quotation_id INT NOT NULL,
  version_number INT NOT NULL,
  status ENUM('DRAFT','SENT','ACCEPTED','REJECTED','CHANGES_REQUESTED','EXPIRED','CANCELLED','SUPERSEDED') NOT NULL DEFAULT 'DRAFT',
  quotation_date DATE NOT NULL,
  valid_until DATE NULL,
  subtotal DECIMAL(14,2) NOT NULL,
  discount_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  tax_rate DECIMAL(5,2) NOT NULL DEFAULT 0,
  tax_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  total_amount DECIMAL(14,2) NOT NULL,
  scope_of_work TEXT NOT NULL,
  terms_and_conditions TEXT NOT NULL,
  notes TEXT NULL,
  created_by INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_quote_versions_id (quotation_id,id),
  UNIQUE KEY uq_quote_versions_number (quotation_id,version_number),
  CONSTRAINT fk_quote_versions_quote FOREIGN KEY (quotation_id) REFERENCES quotations(id),
  CONSTRAINT fk_quote_versions_user FOREIGN KEY (created_by) REFERENCES `user`(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quotation_items (
  id INT NOT NULL AUTO_INCREMENT,
  quotation_version_id INT NOT NULL,
  service_name VARCHAR(180) NOT NULL,
  description TEXT NULL,
  quantity DECIMAL(10,2) NOT NULL,
  unit_price DECIMAL(14,2) NOT NULL,
  tax_rate DECIMAL(5,2) NOT NULL,
  amount DECIMAL(14,2) NOT NULL,
  PRIMARY KEY (id),
  KEY idx_quote_items_version (quotation_version_id),
  CONSTRAINT fk_quote_items_version FOREIGN KEY (quotation_version_id) REFERENCES quotation_versions(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quotation_approvals (
  id INT NOT NULL AUTO_INCREMENT,
  quotation_version_id INT NOT NULL,
  client_id INT NOT NULL,
  approval_status ENUM('PENDING','ACCEPTED','REJECTED','CHANGES_REQUESTED') NOT NULL DEFAULT 'PENDING',
  approval_token_hash CHAR(64) NOT NULL,
  token_expires_at DATETIME NOT NULL,
  recipient_email VARCHAR(150) NOT NULL,
  verification_code_hash CHAR(64) NULL,
  verification_expires_at DATETIME NULL,
  verification_sent_at DATETIME NULL,
  verification_attempts INT NOT NULL DEFAULT 0,
  session_token_hash CHAR(64) NULL,
  session_expires_at DATETIME NULL,
  verified_email VARCHAR(150) NULL,
  remarks TEXT NULL,
  responded_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_quote_approval_token (approval_token_hash),
  UNIQUE KEY uq_quote_approval_version (quotation_version_id),
  CONSTRAINT fk_quote_approval_version FOREIGN KEY (quotation_version_id) REFERENCES quotation_versions(id),
  CONSTRAINT fk_quote_approval_client FOREIGN KEY (client_id) REFERENCES clients(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS engagements (
  id INT NOT NULL AUTO_INCREMENT,
  organization_id INT NOT NULL,
  client_id INT NOT NULL,
  case_id INT NULL,
  quotation_version_id INT NOT NULL,
  start_date DATE NOT NULL,
  authorization_status ENUM('PENDING','AUTHORIZED','NOT_REQUIRED','REVOKED') NOT NULL DEFAULT 'PENDING',
  poa_required TINYINT NOT NULL DEFAULT 0,
  status ENUM('PENDING','ACTIVE','COMPLETED','CANCELLED') NOT NULL DEFAULT 'PENDING',
  created_by INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_engagement_version (quotation_version_id),
  KEY idx_engagement_org (organization_id,case_id),
  CONSTRAINT fk_engagement_org FOREIGN KEY (organization_id) REFERENCES organization(id),
  CONSTRAINT fk_engagement_client FOREIGN KEY (organization_id,client_id) REFERENCES clients(organization_id,id),
  CONSTRAINT fk_engagement_case FOREIGN KEY (organization_id,case_id) REFERENCES cases(organization_id,id),
  CONSTRAINT fk_engagement_version FOREIGN KEY (quotation_version_id) REFERENCES quotation_versions(id),
  CONSTRAINT fk_engagement_creator FOREIGN KEY (created_by) REFERENCES `user`(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Run once after the tables above. The composite key keeps the current version on its quotation.
SET @quote_current_fk_exists = (SELECT COUNT(*) FROM information_schema.table_constraints WHERE constraint_schema=DATABASE() AND table_name='quotations' AND constraint_name='fk_quotations_current_version');
SET @quote_current_fk_sql = IF(@quote_current_fk_exists=0,
  'ALTER TABLE quotations ADD CONSTRAINT fk_quotations_current_version FOREIGN KEY (id,current_version_id) REFERENCES quotation_versions(quotation_id,id)', 'SELECT 1');
PREPARE quote_current_fk_statement FROM @quote_current_fk_sql;
EXECUTE quote_current_fk_statement;
DEALLOCATE PREPARE quote_current_fk_statement;
