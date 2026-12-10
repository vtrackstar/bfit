# Hosted native increment admission — staged contract

Status: framework only. No new endpoint, credentials, grants, migration or customer admission.
Reuse the existing account lock 58241029, identity and consent revisions, raw-string event format, immutable anchor and current history readback. Never accept a browser's claim that a native review passed.

## Request and authority
The user supplies account, intent, expected revision/digest, explicit confirmation, proposed nine canonical raw-string records and necessary native observation evidence. Resolve verified subject and live session independently. The pinned QA subject is the only hosted admission until separately qualified. Never accept client timestamps as server freshness, role claims as operator approval or derived prescription as proof of progression.

Trusted service retrieves current base via the existing owner-scoped reader; verifies exact bytes, nine keys, one changed family, independently evaluates native semantics and replay, and builds a short-lived bound admission envelope. For running, retain pending/recovery observation separately from the final snapshot; do not infer it from finalized history. For pistol, replay journal dispatch. For push-up and pull-up, derive next prescription using the sealed original engine. For routine changes, require exact prior records and one qualified append. Review cannot permit training or deployment.

## Commit boundary
Use an independently authenticated narrowly privileged server identity, not a browser-accessible reviewer flag or service-role key in the client. A server-only admission must bind subject, session, account, intent, expected revision, base digest, candidate digest, scope, identity revision, consent revision, epoch, validator seal and expiry. No token or raw training payload in logs. Verify exact admission and current live session within the existing locked writer transaction; recheck lifecycle, consent, epoch and head before consuming the admission atomically with the event/head update. Reject stale or foreign intent; exact committed retry may return readback only. Preserve existing Weekend Warrior QA path until replacement qualifies. Do not allow the existing public append wrapper to bypass trusted validation for expanded scopes.

## Deployment gates
1. Current separate-process regression passes; independently derive all milestone replays without trusting a submitted derived record.
2. Choose supported restricted server-to-database identity after verifying provider capabilities; no broad role or new spend by default.
3. Test private review and writer boundaries in isolated PostgreSQL: absent/forged/expired/replayed admission, wrong subject/session/epoch, wrong validator seal, different candidate bytes, concurrent commits, rollback and exact readback.
4. Test on a separate disposable hosted history, not the retained revision-2 account history. Qualify each of nine scopes and older revision recovery; prove revocation/deletion fence and export remain intact.
5. Complete privacy and backup/operator review, release admission and CBT deployment. Public guest release remains unchanged.

Limits: the existing QA chain is capped at 16 revisions and 262144 bytes; these are qualification limits, not a production retention policy. Do not silently truncate or overwrite history. No customer access until final release gates.

## Isolated authenticated-ticket rehearsal
`hosted_increment_admission_ticket.py` tests exact signed context, key mismatch, mutation, expiration and atomic consumption with an ephemeral fixture key and temporary PostgreSQL tables. The callback is a trusted fixture seam, not proof of real native validation. Single-connection replay tests do not establish cross-session concurrency; production must use a durable private shared ledger and reconstruct the precommit context under lock. No key distribution decision or production authorization yet.

## Native replay-to-admission bridge (staged December 10)
Separate candidate branch while existing regression runs. CI-only adapter invokes the existing sealed independent replay subprocess itself rather than accepting a submitted review. Recomputes both native subject/revision snapshot digest and raw-row writer digest from the same canonical nine records; checks exact single-family scope, prior continuity, server-owned synthetic context and source evidence; issues an ephemeral fixture admission only after exact sanitized result. Mock-process unit tests cover digest/identity/consent/scope/proof substitutions and timeout; they do not establish actual replay success. Next: exercise against actual browser-origin all-nine fixtures and the restricted writer, integrate tests in existing workflows after previous gate passes. Hosted identity/keys, portable transition service, live admission and separate hosted history remain unresolved. No provider or live release changes.

## Actual native-origin admission coverage harness (staged)
Added an opt-in BFIT_NATIVE_ADMISSION_BRIDGE=1 CI-only hook to the existing restored-browser chain. Requires the independent sealed reviewer and disposable durable rehearsal. Covers first two increments and each subsequent family (ten transitions, nine distinct scopes), passing actual raw pending/recovery observation for 5K; ephemeral ticket stays inside Python; reconstructs writer raw-row context independently, checks seven denials per transition, emits sanitized coverage only. Align source digest with the native sorted source inventory, rather than incidental packet order. This is evidence-to-ticket qualification, not a signed write into the hosted database; the existing local write roundtrip remains unchanged. Enable the hook in the existing installed-durable job after current gates and unit tests qualify, review extra runtime against job timeout. No competing scheduled workflows, production data, or provider changes.
