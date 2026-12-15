# BFit Coach/Team persistence design — draft for review

**Status:** design only / not deployed / no schema migration applied  
**Purpose:** define the smallest tenant-safe hosted data model that can replace the current local SQLite research stores and satisfy the Coach/Team gateway's injected adapters.

## Grounded starting point

A read-only inventory of the live Supabase project shows:

- `bfit_account.identity(account_id, auth_subject, lifecycle, revision, created_at)` is the canonical account-to-auth-subject mapping.
- `bfit_training_candidate` contains dormant account-level training journal/review tables; it is not a Coach/Team workspace or team ledger.
- No Coach/Team workspace, membership, roster, practice occurrence, attendance, or canonical workout-command tables exist.
- The current gateway requires a trusted session resolver, a fresh workspace authorization lookup, and canonical read/write adapters in one transaction. None is mounted to a hosted Coach/Team store.

This document is a proposed model, not an assertion that these tables already exist. The companion artifacts are `technical/production/002_coach_team_schema_design_only.sql` (DDL with forced RLS and no application grants/policies) and `technical/production/coach_team_workout_payload_v1.schema.json` (strict version-1 workout payload contract). Both are design artifacts only and must not be applied to the live project.

## Design decisions

1. **Tenant boundary:** every team-owned row carries `workspace_id`; every query and mutation is scoped by a server-derived workspace membership, never by a browser-selected role or account ID.
2. **Account identity:** coach/owner/member accounts reference `bfit_account.identity.account_id`. The verified session's auth subject must resolve to exactly one active account before any Coach/Team operation.
3. **Athlete roster:** athlete profiles are workspace-owned records and may exist without a BFit login. An optional account link supports later athlete self-service without making account creation a prerequisite for roster tracking.
4. **Role epochs:** membership has a monotonically increasing `epoch`. Revocation, role change, or scope change increments it; each request re-reads membership in the same transaction and rejects stale epochs.
5. **Canonical practice data:** practice occurrence, roster snapshot, attendance, and workout records are server-owned. Browser/local state is a proposal or outbox only.
6. **Idempotency and history:** every write command has a client-generated operation ID, a canonical payload digest, and a unique constraint within its tenant. Retries return the original receipt; conflicting reuse is rejected.
7. **Future analytics:** competition/leaderboard views are projections over reviewed canonical records, not a separate source of truth.

## Proposed logical entities

| Entity | Key fields | Purpose |
|---|---|---|
| `workspace` | id, owner_account_id, lifecycle, revision | Coach's organization / tenant boundary |
| `workspace_member` | workspace_id, account_id, role, status, epoch | Owner, coach, or athlete account access |
| `athlete` | workspace_id, id, optional account_id, status | Roster profile, including athletes without accounts |
| `team` | workspace_id, id, label, status | Squad / training group |
| `team_athlete` | workspace_id, team_id, athlete_id, active_from, active_to | Athlete's team placement over time |
| `practice_occurrence` | workspace_id, team_id, id, scheduled_at, phase, status, revision | One real training occurrence; multiple sessions can share a date |
| `practice_roster` | workspace_id, occurrence_id, athlete_id, roster_state | Immutable roster snapshot for that occurrence |
| `attendance` | workspace_id, occurrence_id, athlete_id, state, recorded_by, revision | Present / absent / excused / late / unknown |
| `workout_command` | workspace_id, occurrence_id, operation_id, actor_account_id, payload_version, payload, digest, receipt | Idempotent canonical workout/attendance command ledger |

## Workout record payload contract

Keep the envelope relational and queryable; keep the evolving exercise prescription in a versioned, validated JSON payload. The first schema version must represent:

- macrocycle and microcycle / phase identifiers;
- practice occurrence, same-day session number (e.g. Session 1 and Session 2), and sequence;
- exercise / drill identifier and completion state;
- sprint distance, resistance mode (sled / hill / flat), and surface;
- isometric intensity band (e.g. 70% or 95%), duration, and equipment/load;
- running workout type, terrain, distance, interval/repetition structure, and rest;
- athlete subject, coach attribution, timestamps, and source operation ID.

Unknown payload versions, missing phase/session identity, invalid units, or mismatched athlete/occurrence scope must fail closed. Do not normalize all workout detail into one opaque snapshot column; preserve stable dimensions for reporting while keeping the payload versioned.

## Required transaction behavior

A single database transaction must:

1. Resolve the verified server session to an active `bfit_account.identity` row.
2. Lock/read the workspace and current membership; verify workspace lifecycle, role, membership status, and epoch.
3. Resolve the occurrence and verify it belongs to the same workspace/team and is still writable.
4. Verify the target athlete is on the occurrence's frozen roster and within the caller's server-derived scope.
5. Validate the command schema and payload digest.
6. Insert the command under a tenant-scoped unique idempotency key; return the stored receipt for an exact retry and reject conflicting reuse.
7. Update canonical attendance/workout projections and revisions atomically.
8. Return only a minimal canonical receipt/projection, never session claims or raw membership rows.

A stale base revision must return a conflict requiring refresh/review; it must never silently overwrite newer canonical data.

## Security and privacy requirements

- Enable and force RLS on every workspace-owned table. Client roles receive no direct table writes; access is through narrowly scoped server functions using verified identity.
- Derive tenant, actor, role, and allowed athlete/group scope on the server. Ignore/reject caller-supplied authority fields.
- Use composite foreign keys containing `workspace_id` so cross-tenant references cannot be formed accidentally.
- Keep membership and service lifecycle checks inside every read/write transaction, including retries.
- Revoke access immediately by changing membership status/epoch; no long-lived browser role cache may authorize writes.
- Store only roster data needed for coaching. Do not put health screening answers, private notes, or unnecessary personal data in team-wide projections.
- Define export, deletion, retention, and audit policy before real athlete records are admitted.
- Keep all write gates default-off until two-account / two-workspace isolation, revocation, idempotency, concurrency, and offline replay tests pass.

## Adapter mapping

| Gateway dependency | Proposed server implementation |
|---|---|
| `resolveTrustedSession` | Existing canonical cookie/session verifier + active identity lookup |
| `authorizeWorkspaceAction` | Transactional workspace/member/role-epoch + occurrence + athlete-scope query |
| `readCanonicalProjection` | Scoped workspace, roster, attendance, and reviewed workout projection |
| `writeCanonicalCommand` | Validated idempotent command insert + atomic canonical projection update |

The gateway must not receive a generic service-role client and perform arbitrary table access. Each adapter should expose only the minimum operations required by the gateway.

## Qualification plan before any migration is applied

- Two independent workspaces cannot read, enumerate, export, or mutate one another's rows.
- Coach, athlete, and owner permissions are tested for every operation and every selected athlete scope.
- Membership revocation and role/epoch change take effect on the next request, including a retry.
- Concurrent writes with the same operation ID are idempotent; conflicting payload reuse is rejected.
- Concurrent different commands cannot lose attendance or workout updates.
- Offline queued commands are revalidated against current membership, roster, occurrence lifecycle, and base revision on reconnect.
- Same-day multiple sessions and phase transitions preserve ordering and attribution.
- Export/deletion and retention behavior is verified before production athlete data is admitted.

## Workout payload contract details

The version-1 JSON Schema constrains the stable workout envelope and typed prescription branches. Sprint entries distinguish flat, hill, and sled work; sled prescriptions require an explicit load. Isometric entries record target intensity percentage, hold duration, sets, implement, and optional external load. Running entries preserve workout type, terrain, distance, repetitions, work/rest intervals, and rest mode. Resistance entries preserve sets, repetitions, load, tempo, and rest. The payload intentionally excludes medical screening and diagnosis fields. Occurrence, athlete, coach, tenant, and permission scope are separately bound by the relational transaction and must not be trusted from the payload alone.

The SQL draft uses composite workspace foreign keys to prevent accidental cross-tenant references, an immutable roster snapshot per occurrence, a mutable attendance projection tied to an idempotent command receipt, and an append-only workout command ledger. Database triggers reject UPDATE, DELETE, and TRUNCATE on the historical roster and command tables. Sequence uniqueness is scoped per athlete, since different athletes can legitimately complete work at the same sequence position. The draft intentionally has no RLS policies or application grants, so it does not accidentally authorize the app before trusted server functions exist.

## Explicit non-actions

This proposal does not create tables, alter RLS, seed users, provision secrets, enable release gates, or deploy a Worker/Edge Function. It is intentionally separate from the production schema until the data contract and migration are reviewed.