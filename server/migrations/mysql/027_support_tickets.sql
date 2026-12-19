CREATE TABLE IF NOT EXISTS support_tickets (
 id VARCHAR(96) NOT NULL PRIMARY KEY, student_uid VARCHAR(96) NOT NULL, branch_id VARCHAR(96) NOT NULL,
 subject VARCHAR(180) NOT NULL, category VARCHAR(48) NOT NULL DEFAULT 'general',
 priority VARCHAR(16) NOT NULL DEFAULT 'normal', status VARCHAR(24) NOT NULL DEFAULT 'open',
 assigned_employee_uid VARCHAR(96) DEFAULT NULL, created_at VARCHAR(64) NOT NULL,
 updated_at VARCHAR(64) NOT NULL, resolved_at VARCHAR(64) DEFAULT NULL,
 KEY idx_support_tickets_branch_status (branch_id,status,updated_at),
 KEY idx_support_tickets_student (student_uid,updated_at),
 KEY idx_support_tickets_assignee (assigned_employee_uid,status,updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS support_ticket_messages (
 id VARCHAR(96) NOT NULL PRIMARY KEY, ticket_id VARCHAR(96) NOT NULL,
 author_uid VARCHAR(96) NOT NULL, author_role VARCHAR(16) NOT NULL,
 body TEXT NOT NULL, created_at VARCHAR(64) NOT NULL,
 KEY idx_support_ticket_messages_ticket (ticket_id,created_at),
 CONSTRAINT fk_support_ticket_messages_ticket FOREIGN KEY (ticket_id) REFERENCES support_tickets(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;