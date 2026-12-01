-- Grievance Portal: full schema
-- Safe for Neon Postgres (v15+). Run via: npm run migrate

CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------
-- Master data
-- ---------------------------------------------------------------
CREATE TABLE companies (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL UNIQUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE packages (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name           TEXT NOT NULL,
  email          TEXT NOT NULL UNIQUE,
  password_hash  TEXT NOT NULL,
  role           TEXT NOT NULL CHECK (role IN ('contractor', 'officer', 'admin')),
  level          SMALLINT CHECK (level BETWEEN 1 AND 3),   -- officers only
  company_id     UUID REFERENCES companies(id),             -- contractors only
  is_active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT contractor_needs_company CHECK (role <> 'contractor' OR company_id IS NOT NULL),
  CONSTRAINT officer_needs_level CHECK (role <> 'officer' OR level IS NOT NULL)
);
CREATE INDEX idx_users_company ON users(company_id);

-- category + package -> officer at each level
CREATE TABLE routing_rules (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category    TEXT NOT NULL CHECK (category IN (
                'payment_delay', 'rfi_inspection_delay', 'drawing_approval_delay',
                'land_site_hindrance', 'utility_shifting', 'extension_of_time', 'other')),
  package_id  UUID NOT NULL REFERENCES packages(id),
  level       SMALLINT NOT NULL CHECK (level BETWEEN 1 AND 3),
  officer_id  UUID NOT NULL REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (category, package_id, level)
);

CREATE TABLE holidays (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  holiday_date  DATE NOT NULL UNIQUE,
  name          TEXT NOT NULL
);

-- Variant D: officer leave + named alternate
CREATE TABLE user_leaves (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES users(id),
  alternate_id  UUID NOT NULL REFERENCES users(id),
  start_date    DATE NOT NULL,
  end_date      DATE NOT NULL,
  CHECK (end_date >= start_date),
  CHECK (alternate_id <> user_id)
);
CREATE INDEX idx_leaves_user_dates ON user_leaves(user_id, start_date, end_date);

-- Test clock: single row. now() used by app = real now + offset_ms
CREATE TABLE test_clock (
  id         SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  offset_ms  BIGINT NOT NULL DEFAULT 0,
  updated_by UUID REFERENCES users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO test_clock (id, offset_ms) VALUES (1, 0);

-- ---------------------------------------------------------------
-- Grievances
-- ---------------------------------------------------------------
CREATE SEQUENCE grievance_no_seq START 1;

CREATE TABLE grievances (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  grievance_no          TEXT NOT NULL UNIQUE
                          DEFAULT ('GRV-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('grievance_no_seq')::text, 6, '0')),
  company_id            UUID NOT NULL REFERENCES companies(id),
  raised_by             UUID NOT NULL REFERENCES users(id),
  package_id            UUID NOT NULL REFERENCES packages(id),
  category              TEXT NOT NULL CHECK (category IN (
                          'payment_delay', 'rfi_inspection_delay', 'drawing_approval_delay',
                          'land_site_hindrance', 'utility_shifting', 'extension_of_time', 'other')),
  subject               TEXT NOT NULL,
  description           TEXT NOT NULL,
  amount_involved       NUMERIC(16,2) CHECK (amount_involved IS NULL OR amount_involved >= 0),
  related_ref           TEXT,
  duplicate_of          UUID REFERENCES grievances(id),

  status                TEXT NOT NULL DEFAULT 'Submitted' CHECK (status IN (
                          'Submitted', 'Acknowledged', 'Under review', 'Awaiting contractor',
                          'Resolved', 'Closed', 'Reopened', 'Breached')),
  current_level         SMALLINT NOT NULL DEFAULT 1 CHECK (current_level BETWEEN 1 AND 3),

  -- Routing snapshot taken at creation (later routing edits do not affect this grievance)
  officer_l1_id         UUID REFERENCES users(id),
  officer_l2_id         UUID REFERENCES users(id),
  officer_l3_id         UUID REFERENCES users(id),
  current_officer_id    UUID REFERENCES users(id),   -- may be the leave alternate (variant D)

  -- Clock
  submitted_at          TIMESTAMPTZ NOT NULL,         -- test-clock time of submission
  sla_start_at          TIMESTAMPTZ NOT NULL,         -- after 18:00 / non-working day => next working day
  level_started_at      TIMESTAMPTZ NOT NULL,
  ack_due_at            TIMESTAMPTZ,
  acknowledged_at       TIMESTAMPTZ,
  original_deadline     TIMESTAMPTZ NOT NULL,         -- deadline for the current level, never moved by pauses
  current_deadline      TIMESTAMPTZ NOT NULL,         -- original + paused working days
  paused_at             TIMESTAMPTZ,                  -- set only while Awaiting contractor
  paused_working_days   INT NOT NULL DEFAULT 0,

  -- Resolution / closure
  resolved_at           TIMESTAMPTZ,
  resolution_reply      TEXT,
  auto_close_at         TIMESTAMPTZ,                  -- resolved_at + 10 working days
  closed_at             TIMESTAMPTZ,
  reopen_count          INT NOT NULL DEFAULT 0,       -- variant C
  reopened_at           TIMESTAMPTZ,
  breached_at           TIMESTAMPTZ,
  satisfaction_rating   SMALLINT CHECK (satisfaction_rating BETWEEN 1 AND 5),
  satisfaction_comment  TEXT,

  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_griev_company    ON grievances(company_id);
CREATE INDEX idx_griev_officer    ON grievances(current_officer_id);
CREATE INDEX idx_griev_status     ON grievances(status);
CREATE INDEX idx_griev_dup_lookup ON grievances(company_id, package_id, category, submitted_at DESC);
CREATE INDEX idx_griev_subject_trgm ON grievances USING gin (subject gin_trgm_ops);
-- Escalation scanner: only grievances whose clock is running
CREATE INDEX idx_griev_deadline_active ON grievances(current_deadline)
  WHERE status IN ('Submitted', 'Acknowledged', 'Under review', 'Reopened');
-- Auto-close scanner
CREATE INDEX idx_griev_autoclose ON grievances(auto_close_at) WHERE status = 'Resolved';

-- One escalation per level per cycle, enforced by the database.
-- Even if two servers/workers race, the second INSERT fails on the unique key.
CREATE TABLE grievance_escalations (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  grievance_id   UUID NOT NULL REFERENCES grievances(id) ON DELETE CASCADE,
  cycle          INT NOT NULL DEFAULT 0,              -- reopen_count at time of escalation
  from_level     SMALLINT NOT NULL CHECK (from_level BETWEEN 1 AND 3),
  to_level       SMALLINT CHECK (to_level BETWEEN 2 AND 3),  -- NULL when breached after L3
  from_officer_id UUID REFERENCES users(id),
  to_officer_id   UUID REFERENCES users(id),
  escalated_at   TIMESTAMPTZ NOT NULL,                -- test-clock time
  UNIQUE (grievance_id, cycle, from_level)
);

-- Pause history (Awaiting contractor)
CREATE TABLE grievance_pauses (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  grievance_id          UUID NOT NULL REFERENCES grievances(id) ON DELETE CASCADE,
  paused_at             TIMESTAMPTZ NOT NULL,
  resumed_at            TIMESTAMPTZ,
  working_days_paused   INT
);
CREATE INDEX idx_pauses_griev ON grievance_pauses(grievance_id);
-- at most one open pause per grievance
CREATE UNIQUE INDEX uq_open_pause ON grievance_pauses(grievance_id) WHERE resumed_at IS NULL;

-- ---------------------------------------------------------------
-- Conversation (visible to contractor) vs internal notes (officers only)
-- ---------------------------------------------------------------
CREATE TABLE grievance_messages (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  grievance_id  UUID NOT NULL REFERENCES grievances(id) ON DELETE CASCADE,
  sender_id     UUID NOT NULL REFERENCES users(id),
  sender_role   TEXT NOT NULL CHECK (sender_role IN ('contractor', 'officer', 'admin')),
  kind          TEXT NOT NULL DEFAULT 'message' CHECK (kind IN ('message', 'info_request', 'reply', 'resolution', 'dispute')),
  body          TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_msg_griev ON grievance_messages(grievance_id, created_at);

-- Separate table on purpose: contractor-facing queries never touch it.
CREATE TABLE internal_notes (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  grievance_id  UUID NOT NULL REFERENCES grievances(id) ON DELETE CASCADE,
  author_id     UUID NOT NULL REFERENCES users(id),
  body          TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_notes_griev ON internal_notes(grievance_id, created_at);

CREATE TABLE attachments (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  grievance_id  UUID NOT NULL REFERENCES grievances(id) ON DELETE CASCADE,
  message_id    UUID REFERENCES grievance_messages(id) ON DELETE CASCADE,
  note_id       UUID REFERENCES internal_notes(id) ON DELETE CASCADE,
  is_internal   BOOLEAN NOT NULL DEFAULT FALSE,
  uploaded_by   UUID NOT NULL REFERENCES users(id),
  file_name     TEXT NOT NULL,
  mime_type     TEXT,
  size_bytes    BIGINT,
  url           TEXT NOT NULL,
  public_id     TEXT,                                  -- Storage-provider object id
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT one_parent CHECK (NOT (message_id IS NOT NULL AND note_id IS NOT NULL)),
  -- anything linked to an internal note must be flagged internal
  CONSTRAINT note_means_internal CHECK (note_id IS NULL OR is_internal = TRUE)
);
CREATE INDEX idx_att_griev ON attachments(grievance_id);

-- ---------------------------------------------------------------
-- History, notifications, audit
-- ---------------------------------------------------------------
-- Human-readable timeline (status changes, escalations, leave redirects)
CREATE TABLE grievance_history (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  grievance_id      UUID NOT NULL REFERENCES grievances(id) ON DELETE CASCADE,
  action            TEXT NOT NULL,       -- submitted, acknowledged, escalated, paused, resumed, resolved, ...
  from_status       TEXT,
  to_status         TEXT,
  from_level        SMALLINT,
  to_level          SMALLINT,
  actor_id          UUID REFERENCES users(id),   -- NULL = system
  from_officer_id   UUID REFERENCES users(id),   -- variant D: named officer
  to_officer_id     UUID REFERENCES users(id),   -- variant D: alternate actually assigned
  detail            TEXT,
  created_at        TIMESTAMPTZ NOT NULL         -- test-clock time
);
CREATE INDEX idx_hist_griev ON grievance_history(grievance_id, created_at);

CREATE TABLE notifications_outbox (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES users(id),
  grievance_id  UUID REFERENCES grievances(id) ON DELETE CASCADE,
  channel       TEXT NOT NULL CHECK (channel IN ('email', 'in_app')),
  event         TEXT NOT NULL,
  subject       TEXT NOT NULL,
  body          TEXT NOT NULL,
  is_read       BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_notif_user ON notifications_outbox(user_id, created_at DESC);

-- Field-level audit: who, what, old value, new value, when
CREATE TABLE audit_log (
  id           BIGSERIAL PRIMARY KEY,
  actor_id     UUID REFERENCES users(id),            -- NULL = system
  entity_type  TEXT NOT NULL,                        -- grievance, routing_rule, user, holiday, test_clock ...
  entity_id    TEXT NOT NULL,
  action       TEXT NOT NULL,                        -- create, update, delete
  field        TEXT,
  old_value    JSONB,
  new_value    JSONB,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_audit_entity ON audit_log(entity_type, entity_id, created_at);

-- Audit log is append-only
CREATE OR REPLACE FUNCTION audit_log_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_no_update
  BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION audit_log_immutable();