CREATE TABLE IF NOT EXISTS support_tickets (
 id TEXT PRIMARY KEY, student_uid TEXT NOT NULL, branch_id TEXT NOT NULL,
 subject TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'general',
 priority TEXT NOT NULL DEFAULT 'normal' CHECK(priority IN ('normal','urgent')),
 status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','in_progress','waiting_student','resolved','closed')),
 assigned_employee_uid TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, resolved_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_support_tickets_branch_status ON support_tickets(branch_id,status,updated_at);
CREATE INDEX IF NOT EXISTS idx_support_tickets_student ON support_tickets(student_uid,updated_at);
CREATE INDEX IF NOT EXISTS idx_support_tickets_assignee ON support_tickets(assigned_employee_uid,status,updated_at);
CREATE TABLE IF NOT EXISTS support_ticket_messages (
 id TEXT PRIMARY KEY, ticket_id TEXT NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
 author_uid TEXT NOT NULL, author_role TEXT NOT NULL CHECK(author_role IN ('student','employee','admin')),
 body TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_support_ticket_messages_ticket ON support_ticket_messages(ticket_id,created_at);