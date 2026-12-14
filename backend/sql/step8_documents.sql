CREATE TABLE IF NOT EXISTS document_categories (
  id INT NOT NULL AUTO_INCREMENT,
  organization_id INT NOT NULL,
  category_name VARCHAR(100) NOT NULL,
  is_active TINYINT NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_document_categories_org_id (organization_id, id),
  UNIQUE KEY uq_document_categories_org_name (organization_id, category_name),
  KEY idx_document_categories_org_active (organization_id, is_active),
  CONSTRAINT fk_document_categories_organization FOREIGN KEY (organization_id) REFERENCES organization (id) ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- CREATE TABLE IF NOT EXISTS does not change tables from a partially run migration.
-- Ensure the composite target key exists before creating the organization-scoped FK.
SET @category_id_key_exists = (
  SELECT COUNT(*)
  FROM information_schema.statistics
  WHERE table_schema = DATABASE()
    AND table_name = 'document_categories'
    AND index_name = 'uq_document_categories_org_id'
);
SET @category_id_key_sql = IF(
  @category_id_key_exists = 0,
  'ALTER TABLE document_categories ADD UNIQUE KEY uq_document_categories_org_id (organization_id, id)',
  'SELECT 1'
);
PREPARE category_id_key_statement FROM @category_id_key_sql;
EXECUTE category_id_key_statement;
DEALLOCATE PREPARE category_id_key_statement;

CREATE TABLE IF NOT EXISTS documents (
  id INT NOT NULL AUTO_INCREMENT,
  organization_id INT NOT NULL,
  case_id INT NOT NULL,
  hearing_id INT NULL,
  task_id INT NULL,
  category_id INT NOT NULL,
  document_name VARCHAR(180) NOT NULL,
  description TEXT NULL,
  document_date DATE NULL,
  current_version_id INT NULL,
  status ENUM('ACTIVE','ARCHIVED') NOT NULL DEFAULT 'ACTIVE',
  created_by INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_documents_org_id (organization_id, id),
  KEY idx_documents_org_case (organization_id, case_id, status),
  KEY idx_documents_org_category (organization_id, category_id),
  KEY idx_documents_org_status_updated (organization_id, status, updated_at),
  CONSTRAINT fk_documents_case FOREIGN KEY (organization_id, case_id) REFERENCES cases (organization_id, id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_documents_category FOREIGN KEY (organization_id, category_id) REFERENCES document_categories (organization_id, id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_documents_created_by FOREIGN KEY (created_by) REFERENCES `user` (id) ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS document_versions (
  id INT NOT NULL AUTO_INCREMENT,
  organization_id INT NOT NULL,
  document_id INT NOT NULL,
  version_number INT NOT NULL,
  original_filename VARCHAR(255) NOT NULL,
  s3_object_key VARCHAR(1024) NOT NULL,
  file_size BIGINT UNSIGNED NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  checksum VARCHAR(128) NULL,
  upload_status ENUM('PENDING','PROCESSING','AVAILABLE','FAILED') NOT NULL DEFAULT 'PENDING',
  version_notes VARCHAR(1000) NULL,
  uploaded_by INT NOT NULL,
  uploaded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_document_versions_org_id (organization_id, id),
  UNIQUE KEY uq_document_versions_number (organization_id, document_id, version_number),
  UNIQUE KEY uq_document_versions_key (s3_object_key(255)),
  KEY idx_document_versions_org_document_status (organization_id, document_id, upload_status),
  CONSTRAINT fk_document_versions_document FOREIGN KEY (organization_id, document_id) REFERENCES documents (organization_id, id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_document_versions_uploaded_by FOREIGN KEY (uploaded_by) REFERENCES `user` (id) ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS document_activity_logs (
  id INT NOT NULL AUTO_INCREMENT,
  organization_id INT NOT NULL,
  document_id INT NOT NULL,
  version_id INT NULL,
  action VARCHAR(60) NOT NULL,
  performed_by INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_document_activity_document (organization_id, document_id, created_at),
  CONSTRAINT fk_document_activity_document FOREIGN KEY (organization_id, document_id) REFERENCES documents (organization_id, id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_document_activity_version FOREIGN KEY (organization_id, version_id) REFERENCES document_versions (organization_id, id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_document_activity_user FOREIGN KEY (performed_by) REFERENCES `user` (id) ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE documents
  ADD CONSTRAINT fk_documents_current_version FOREIGN KEY (organization_id, current_version_id)
  REFERENCES document_versions (organization_id, id) ON UPDATE CASCADE ON DELETE RESTRICT;

INSERT IGNORE INTO document_categories (organization_id, category_name)
SELECT o.id, category.category_name
FROM organization o
CROSS JOIN (
  SELECT 'Notices' category_name UNION ALL SELECT 'Orders' UNION ALL SELECT 'Submissions'
  UNION ALL SELECT 'Financial Documents' UNION ALL SELECT 'Power of Attorney'
  UNION ALL SELECT 'Client Correspondence' UNION ALL SELECT 'Additional Information' UNION ALL SELECT 'Others'
) category;
