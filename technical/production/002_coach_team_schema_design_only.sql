-- DESIGN ONLY. NOT A LIVE MIGRATION. DO NOT EXECUTE AGAINST SUPABASE.
-- Companion to docs/COACH-TEAM-PERSISTENCE-DESIGN-DRAFT.md.
-- This file defines a proposed tenant-owned persistence contract only.
-- It deliberately grants no privileges, creates no client policies, and wires no
-- application role. Apply only after separate schema/RLS/retention review.
--
-- Identity dependency verified in the live project:
--   bfit_account.identity(account_id uuid PRIMARY KEY, auth_subject uuid, lifecycle, ...)
-- Account identity must be resolved by the trusted server session adapter before
-- any of these tables are touched. Never accept account_id, role, or workspace
-- authority from a browser request.

BEGIN;

CREATE SCHEMA IF NOT EXISTS bfit_coach_team;

CREATE TABLE bfit_coach_team.workspace (
  workspace_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_account_id uuid NOT NULL REFERENCES bfit_account.identity(account_id),
  display_name text NOT NULL CHECK (length(btrim(display_name)) BETWEEN 1 AND 100),
  lifecycle text NOT NULL DEFAULT 'active'
    CHECK (lifecycle IN ('active','suspended','closed')),
  revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE bfit_coach_team.workspace_member (
  workspace_id uuid NOT NULL REFERENCES bfit_coach_team.workspace(workspace_id),
  account_id uuid NOT NULL REFERENCES bfit_account.identity(account_id),
  role text NOT NULL CHECK (role IN ('owner','coach','assistant','athlete')),
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('invited','active','suspended','revoked')),
  -- Increment on every role, status, or scope change; stale requests fail closed.
  epoch bigint NOT NULL DEFAULT 1 CHECK (epoch > 0),
  granted_by uuid REFERENCES bfit_account.identity(account_id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, account_id)
);
CREATE INDEX workspace_member_account_idx
  ON bfit_coach_team.workspace_member(account_id, status);

CREATE TABLE bfit_coach_team.athlete (
  workspace_id uuid NOT NULL REFERENCES bfit_coach_team.workspace(workspace_id),
  athlete_id uuid NOT NULL DEFAULT gen_random_uuid(),
  account_id uuid REFERENCES bfit_account.identity(account_id),
  display_name text NOT NULL CHECK (length(btrim(display_name)) BETWEEN 1 AND 100),
  lifecycle text NOT NULL DEFAULT 'active'
    CHECK (lifecycle IN ('active','inactive','archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, athlete_id),
  UNIQUE (workspace_id, athlete_id, account_id)
);
CREATE INDEX athlete_account_idx
  ON bfit_coach_team.athlete(account_id) WHERE account_id IS NOT NULL;

CREATE TABLE bfit_coach_team.team (
  workspace_id uuid NOT NULL REFERENCES bfit_coach_team.workspace(workspace_id),
  team_id uuid NOT NULL DEFAULT gen_random_uuid(),
  label text NOT NULL CHECK (length(btrim(label)) BETWEEN 1 AND 100),
  lifecycle text NOT NULL DEFAULT 'active'
    CHECK (lifecycle IN ('active','inactive','archived')),
  revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, team_id)
);

CREATE TABLE bfit_coach_team.team_athlete (
  workspace_id uuid NOT NULL,
  team_id uuid NOT NULL,
  athlete_id uuid NOT NULL,
  active_from date NOT NULL DEFAULT current_date,
  active_to date,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, team_id, athlete_id, active_from),
  FOREIGN KEY (workspace_id, team_id)
    REFERENCES bfit_coach_team.team(workspace_id, team_id),
  FOREIGN KEY (workspace_id, athlete_id)
    REFERENCES bfit_coach_team.athlete(workspace_id, athlete_id),
  CHECK (active_to IS NULL OR active_to >= active_from)
);
CREATE INDEX team_athlete_current_idx
  ON bfit_coach_team.team_athlete(workspace_id, team_id, athlete_id)
  WHERE active_to IS NULL;

CREATE TABLE bfit_coach_team.practice_occurrence (
  workspace_id uuid NOT NULL,
  occurrence_id uuid NOT NULL DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL,
  scheduled_at timestamptz NOT NULL,
  -- Distinguishes multiple sessions on the same local practice date.
  session_number integer NOT NULL DEFAULT 1 CHECK (session_number BETWEEN 1 AND 20),
  phase_key text NOT NULL CHECK (length(btrim(phase_key)) BETWEEN 1 AND 100),
  lifecycle text NOT NULL DEFAULT 'scheduled'
    CHECK (lifecycle IN ('scheduled','in_progress','review','completed','cancelled')),
  revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_by uuid NOT NULL REFERENCES bfit_account.identity(account_id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, occurrence_id),
  FOREIGN KEY (workspace_id, team_id)
    REFERENCES bfit_coach_team.team(workspace_id, team_id),
  UNIQUE (workspace_id, team_id, scheduled_at, session_number)
);
CREATE INDEX practice_occurrence_schedule_idx
  ON bfit_coach_team.practice_occurrence(workspace_id, team_id, scheduled_at DESC);

-- Immutable roster snapshot for the occurrence. Later roster changes do not
-- silently rewrite who was assigned to the historical practice.
CREATE TABLE bfit_coach_team.practice_roster (
  workspace_id uuid NOT NULL,
  occurrence_id uuid NOT NULL,
  athlete_id uuid NOT NULL,
  roster_state text NOT NULL DEFAULT 'assigned'
    CHECK (roster_state IN ('assigned','withdrawn')),
  added_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, occurrence_id, athlete_id),
  FOREIGN KEY (workspace_id, occurrence_id)
    REFERENCES bfit_coach_team.practice_occurrence(workspace_id, occurrence_id),
  FOREIGN KEY (workspace_id, athlete_id)
    REFERENCES bfit_coach_team.athlete(workspace_id, athlete_id)
);

-- Current attendance projection. Every mutation must be paired with an immutable
-- workout_command receipt in the same transaction and increment revision.
CREATE TABLE bfit_coach_team.attendance (
  workspace_id uuid NOT NULL,
  occurrence_id uuid NOT NULL,
  athlete_id uuid NOT NULL,
  state text NOT NULL CHECK (state IN ('present','absent','partial','excused','late','unknown')),
  revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
  last_operation_id uuid NOT NULL,
  recorded_by uuid NOT NULL REFERENCES bfit_account.identity(account_id),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, occurrence_id, athlete_id),
  FOREIGN KEY (workspace_id, occurrence_id, athlete_id)
    REFERENCES bfit_coach_team.practice_roster(workspace_id, occurrence_id, athlete_id)
);

-- Idempotent append-only command ledger. Payload version 1 must be validated by
-- a server-side schema validator before insert. Stable query dimensions are
-- relational; detailed exercise prescription remains versioned JSONB.
CREATE TABLE bfit_coach_team.workout_command (
  workspace_id uuid NOT NULL,
  operation_id uuid NOT NULL,
  occurrence_id uuid NOT NULL,
  actor_account_id uuid NOT NULL REFERENCES bfit_account.identity(account_id),
  payload_version integer NOT NULL CHECK (payload_version = 1),
  command_kind text NOT NULL
    CHECK (command_kind IN ('attendance','workout','phase-transition','practice-review')),
  athlete_id uuid,
  macrocycle_key text,
  microcycle_key text,
  phase_key text NOT NULL CHECK (length(btrim(phase_key)) BETWEEN 1 AND 100),
  session_number integer NOT NULL CHECK (session_number BETWEEN 1 AND 20),
  sequence_number integer NOT NULL CHECK (sequence_number > 0),
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
  payload_digest text NOT NULL CHECK (payload_digest ~ '^[a-f0-9]{64}$'),
  base_revision bigint NOT NULL CHECK (base_revision >= 0),
  result_revision bigint NOT NULL CHECK (result_revision > base_revision),
  receipt jsonb NOT NULL CHECK (jsonb_typeof(receipt) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, operation_id),
  FOREIGN KEY (workspace_id, occurrence_id)
    REFERENCES bfit_coach_team.practice_occurrence(workspace_id, occurrence_id),
  FOREIGN KEY (workspace_id, occurrence_id, athlete_id)
    REFERENCES bfit_coach_team.practice_roster(workspace_id, occurrence_id, athlete_id),
  UNIQUE (workspace_id, occurrence_id, athlete_id, session_number, sequence_number),
  CHECK (command_kind <> 'attendance' OR athlete_id IS NOT NULL)
);
ALTER TABLE bfit_coach_team.attendance
  ADD CONSTRAINT attendance_last_operation_fk
  FOREIGN KEY (workspace_id, last_operation_id)
  REFERENCES bfit_coach_team.workout_command(workspace_id, operation_id);

CREATE INDEX workout_command_occurrence_idx
  ON bfit_coach_team.workout_command(workspace_id, occurrence_id, created_at, sequence_number);
CREATE INDEX workout_command_athlete_idx
  ON bfit_coach_team.workout_command(workspace_id, athlete_id, created_at)
  WHERE athlete_id IS NOT NULL;

-- Historical commands and occurrence roster snapshots are append-only.
-- Corrections are represented by new commands, never in-place rewrites.
CREATE FUNCTION bfit_coach_team.reject_historical_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $
BEGIN
  RAISE EXCEPTION 'Coach/Team historical records are immutable';
END;
$;
REVOKE ALL ON FUNCTION bfit_coach_team.reject_historical_mutation() FROM PUBLIC;

CREATE TRIGGER workout_command_no_row_mutation
  BEFORE UPDATE OR DELETE ON bfit_coach_team.workout_command
  FOR EACH ROW EXECUTE FUNCTION bfit_coach_team.reject_historical_mutation();
CREATE TRIGGER workout_command_no_truncate
  BEFORE TRUNCATE ON bfit_coach_team.workout_command
  FOR EACH STATEMENT EXECUTE FUNCTION bfit_coach_team.reject_historical_mutation();
CREATE TRIGGER practice_roster_no_row_mutation
  BEFORE UPDATE OR DELETE ON bfit_coach_team.practice_roster
  FOR EACH ROW EXECUTE FUNCTION bfit_coach_team.reject_historical_mutation();
CREATE TRIGGER practice_roster_no_truncate
  BEFORE TRUNCATE ON bfit_coach_team.practice_roster
  FOR EACH STATEMENT EXECUTE FUNCTION bfit_coach_team.reject_historical_mutation();

-- RLS is forced and there are deliberately no policies or grants in this draft:
-- application roles therefore receive no access. The trusted host adapter must
-- be implemented with narrowly scoped server-side functions before any grants
-- or policies are considered.
DO $$
DECLARE relation_name text;
BEGIN
  FOREACH relation_name IN ARRAY ARRAY[
    'workspace','workspace_member','athlete','team','team_athlete',
    'practice_occurrence','practice_roster','attendance','workout_command'
  ] LOOP
    EXECUTE format(
      'ALTER TABLE bfit_coach_team.%I ENABLE ROW LEVEL SECURITY',
      relation_name
    );
    EXECUTE format(
      'ALTER TABLE bfit_coach_team.%I FORCE ROW LEVEL SECURITY',
      relation_name
    );
    EXECUTE format(
      'REVOKE ALL ON TABLE bfit_coach_team.%I FROM PUBLIC',
      relation_name
    );
  END LOOP;
END $$;

REVOKE ALL ON SCHEMA bfit_coach_team FROM PUBLIC;

COMMIT;

-- REVIEW ITEMS BEFORE THIS CAN BECOME A REAL MIGRATION:
-- 1. Confirm owner-membership invariant and invite lifecycle / invitation tokens.
-- 2. Decide if athlete account links may be shared across workspaces; current
--    schema intentionally permits the same account to have separate workspace
--    athlete profiles.
-- 3. Implement a command function that locks workspace, membership, occurrence,
--    roster, and current revision in one transaction and performs idempotent
--    insert/update; conflicting operation_id reuse must reject differing digest.
-- 4. Add append-only enforcement for workout_command (including TRUNCATE) and
--    explicit server-only execution grants after role and function review.
-- 5. Add export, deletion, retention, audit, and guardian/minor policy before
--    any real athlete data is admitted. This draft is not a substitute for those.
