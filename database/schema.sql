-- Campus Vault MySQL 8 Schema
-- Engine: InnoDB | Charset: utf8mb4

CREATE DATABASE IF NOT EXISTS campus_vault
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE campus_vault;

-- 1. Users table (replaces Supabase Auth)
CREATE TABLE IF NOT EXISTS users (
  id CHAR(36) NOT NULL,
  email VARCHAR(255) NOT NULL,
  username VARCHAR(100) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('student', 'admin') NOT NULL DEFAULT 'student',
  is_banned TINYINT(1) NOT NULL DEFAULT 0,
  ban_reason VARCHAR(255) NULL,
  banned_at TIMESTAMP NULL,
  reset_token_hash VARCHAR(64) NULL,
  reset_token_expires TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_reset_token (reset_token_hash)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Profiles table (1-to-1 with users)
CREATE TABLE IF NOT EXISTS profiles (
  id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  name VARCHAR(150) NOT NULL,
  branch VARCHAR(200) NULL,
  year VARCHAR(100) NULL,
  bio TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_profiles_user_id (user_id),
  CONSTRAINT fk_profiles_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Locations / Course Categories table
CREATE TABLE IF NOT EXISTS locations (
  id VARCHAR(50) NOT NULL,
  name VARCHAR(100) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Files table (metadata for uploaded resources in server/uploads/)
CREATE TABLE IF NOT EXISTS files (
  id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  location_id VARCHAR(50) NOT NULL,
  name VARCHAR(255) NOT NULL,
  size_bytes BIGINT NOT NULL,
  storage_path VARCHAR(500) NOT NULL,
  downloads BIGINT NOT NULL DEFAULT 0,
  subject VARCHAR(255) NULL,
  file_type VARCHAR(50) NULL,
  status ENUM('pending', 'published', 'under_investigation', 'hidden') NOT NULL DEFAULT 'published',
  moderation_note VARCHAR(500) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_files_user_id (user_id),
  KEY idx_files_location_id (location_id),
  KEY idx_files_status (status),
  KEY idx_files_created_at (created_at),
  CONSTRAINT fk_files_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_files_location
    FOREIGN KEY (location_id) REFERENCES locations(id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
