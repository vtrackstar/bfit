# Coach/Team local-practice to canonical-payload adapter

Status: implementation boundary only; no production writes or authorization.

## Source contract

The adapter consumes the reviewed athlete snapshot returned by the research store's
`historyDraft(tenant, session, actor, athlete)` method. That snapshot includes the
local session key, date, practice revision, and the athlete's reviewed records.
Local identifiers use fixture-style keys and are deliberately not accepted as
canonical database UUIDs.

## Mapping rules

- A caller must supply canonical occurrence and athlete UUIDs, session number,
  sequence number, exact ISO timestamp, and macrocycle/microcycle/phase references.
  The adapter never derives a canonical UUID from a local key or guesses a second
  session number from date/order.
- The source athlete key must match the reviewed snapshot and be explicitly mapped
  to the canonical athlete UUID by the calling application.
- Every reviewed source record must be mapped through an explicit `resolveEntry`
  function into a complete v1 entry. Sprint, isometric, running, resistance,
  plyometric, skill, and other prescriptions are validated without silent unit
  conversion or defaulting. Sled load is required for sled sprint entries.
- The proposal retains local stream/record/assignment/block/ordinal provenance
  separately from the canonical payload. This allows later reconciliation without
  putting local fixture IDs into the server-owned payload.
- Missing or ambiguous mappings hold the entire proposal. No partial payload,
  implicit athlete identity, inferred phase, inferred timestamp, or silently
  discarded record is allowed.
- The adapter does not accept actor, workspace, role, grant, or membership data.
  Those values must be resolved and checked by the trusted server session boundary.
- The module also exports `validateCoachTeamWorkoutPayloadV1(payload)`, the shared strict version-1 envelope/entry validator used before a proposal is returned. Optional fields remain optional where the JSON Schema says they are optional (including sprint rest seconds); enum, numeric-bound, and length checks are enforced for supplied values. Supplied coach notes are rejected if malformed rather than silently omitted. The result is `PROPOSAL_ONLY`, with `authority: none`, `writeAuthorized: false`,
  and `historyPublished: false`. It is an outbox candidate, not a sync operation.

## Same-day sessions and ordering

The local practice model identifies a session occurrence by its local session key
and date; the canonical contract separately requires an occurrence UUID and
session number. Two practices on the same date therefore remain distinct only
when the trusted mapping supplies distinct occurrence UUIDs and explicit session
numbers (for example, Session 1 and Session 2). Sequence number is supplied
explicitly per athlete/occurrence; it is not inferred from array order.

## Remaining integration

The current research store is a disposable SQLite fixture adapter. Production
integration still needs a server-owned occurrence/athlete mapping endpoint, a
trusted session check, durable outbox storage, idempotent command receipts, and
conflict/reconciliation handling. This module intentionally does not simulate
those missing services.
