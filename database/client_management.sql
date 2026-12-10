-- Run in MySQL Workbench after the `organization` and `user` tables exist.
-- This schema keeps tax identifiers encrypted and scoped for duplicate checks to each organization.
-- Set backend CLIENT_DATA_ENCRYPTION_KEY to a persistent 32-byte hex key (generate with: openssl rand -hex 32).

CREATE TABLE IF NOT EXISTS clients (
  id INT NOT NULL AUTO_INCREMENT,
  organization_id INT NOT NULL,
  client_type ENUM('INDIVIDUAL', 'BUSINESS') NOT NULL,
  client_name VARCHAR(200) NOT NULL,
  email VARCHAR(254) NULL,
  phone VARCHAR(32) NULL,
  pan_number VARBINARY(128) NULL COMMENT 'AES-256-GCM encrypted PAN; never store plaintext.',
  pan_fingerprint BINARY(32) NULL COMMENT 'Keyed lookup fingerprint; unique only inside one organization.',
  pan_last_four CHAR(4) NULL,
  gstin VARBINARY(128) NULL COMMENT 'AES-256-GCM encrypted GSTIN; never store plaintext.',
  gstin_fingerprint BINARY(32) NULL COMMENT 'Keyed lookup fingerprint; unique only inside one organization.',
  gstin_last_four CHAR(4) NULL,
  address VARCHAR(500) NULL,
  city VARCHAR(120) NULL,
  state VARCHAR(120) NULL,
  pincode CHAR(6) NULL,
  notes TEXT NULL,
  status ENUM('ACTIVE', 'ARCHIVED') NOT NULL DEFAULT 'ACTIVE',
  created_by_user_id INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_clients_organization_id (organization_id, id),
  UNIQUE KEY uq_clients_organization_pan (organization_id, pan_fingerprint),
  UNIQUE KEY uq_clients_organization_gstin (organization_id, gstin_fingerprint),
  KEY idx_clients_organization_name (organization_id, client_name),
  KEY idx_clients_organization_email (organization_id, email),
  KEY idx_clients_organization_status (organization_id, status),
  KEY idx_clients_organization_phone (organization_id, phone),
  CONSTRAINT fk_clients_organization
    FOREIGN KEY (organization_id) REFERENCES organization (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_clients_created_by
    FOREIGN KEY (created_by_user_id) REFERENCES `user` (id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS client_activity (
  id INT NOT NULL AUTO_INCREMENT,
  organization_id INT NOT NULL,
  client_id INT NOT NULL,
  actor_user_id INT NOT NULL,
  action ENUM('CREATED', 'UPDATED', 'ARCHIVED', 'RESTORED') NOT NULL,
  details JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_client_activity_timeline (organization_id, client_id, created_at),
  CONSTRAINT fk_client_activity_client
    FOREIGN KEY (organization_id, client_id) REFERENCES clients (organization_id, id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_client_activity_actor
    FOREIGN KEY (actor_user_id) REFERENCES `user` (id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
