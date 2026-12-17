CREATE TABLE IF NOT EXISTS employee_profiles (
  user_uid VARCHAR(64) NOT NULL PRIMARY KEY,
  job_title VARCHAR(100) NOT NULL,
  created_by VARCHAR(191) NOT NULL,
  updated_at VARCHAR(64) NOT NULL,
  CONSTRAINT fk_employee_profiles_user FOREIGN KEY (user_uid) REFERENCES users(uid) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS employee_permissions (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  user_uid VARCHAR(64) NOT NULL,
  permission_key VARCHAR(100) NOT NULL,
  created_at VARCHAR(64) NOT NULL,
  UNIQUE KEY uq_employee_permission (user_uid, permission_key),
  KEY idx_employee_permissions_user (user_uid),
  CONSTRAINT fk_employee_permissions_user FOREIGN KEY (user_uid) REFERENCES users(uid) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
