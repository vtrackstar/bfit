# Controlled hosted QA acceptance — launch-only work
Status: hard-disabled hosted smoke PASS; signing transport not yet live-qualified. Do not conflate candidate, isolated fixture, hosted staging and public release.
| Gate | Required evidence | Status |
|---|---|---|
| Hosted baseline | 27/27 exact disabled source files; JWT verification; actual anonymous 401/authenticated 503/local logout | PASS 48710700946 |
| Server-side key generation | two distinct 32-byte keys born revoked, purpose-specific HMAC denied, rollback and zero rows | PASS actual hosted rollback 2026-12-10 ET |
| Secret store transport | verified TLS and result handling; scoped PAT; exact test namespace absent initially; official create/list/delete; rollback; zero residue | HOLD local operator |
| Runtime import | authenticated non-signing, non-writing canary proving intended temporary secrets imported; no key values/hashes in response; exact identity/window; cleanup | HOLD separate qualification |
| Activation bundle | exact 28 files and digest, separate endpoint hard-off until explicit reviewed environment config; never replace existing disabled endpoint blindly | candidate build PASS, deployed NO |
| QA identity | fixed enrolled disposable subject/account, current authenticated session, verified native-origin anchor and head, no customer account | HOLD new observation; no session at rest |
| Write authority | matching purpose keys and bounded DB/runtime window <=15 minutes, explicit consent and admitted scope, denied outside window | isolated PASS, actual HOLD |
| Transition | existing fictional native history to mixed, immutable prior anchor/event prefix, exact replay digest, receipt verified | isolated PASS, actual HOLD |
| Append | valid new fictional workout, exact receipt and head delta; no silent overwrite | isolated PASS, actual HOLD |
| Retry/conflict | replay same intent, stale digest, different intent, wrong account, revoked key, expired window; no extra event | isolated PASS, actual HOLD |
| Privacy | pause write and revoke keys; read/export if allowed, restore-review independent and one-time; no training apply; explicit erasure decision only | isolated PASS, actual HOLD |
| Cleanup | close writes, revoke keys, remove only exact QA secrets, logout, verify no active authority; retain required privacy access for committed fictional history | HOLD |
| Device | private candidate on physical iPhone, separate test data; installation, offline save/reopen, reconnect, duplicate denial, export and clear error states | HOLD |
| Pilot | designated small cohort, privacy/consent and support instructions, record reconciliation and rollback owner | HOLD |
| Public guide | actual public frontend artifact and reviewed guide content, exact approved revision/evidence, refresh source fingerprint only after review, no offline/account claims until available | HOLD |
## Observed release-source drift
Read-only audit 48711196602 on 0d4d6aecea30cd6702a71516ba9b53e663578b68 compared current fingerprint scope against approved revision 57c12476ed0be723f9823e56e5272987a99599bc: 884 tracked files; 245 changed paths: 0 under app/, 234 technical, 6 milestones, 4 guide files and 1 assets manifest. This is not proof of hosted byte equivalence or unchanged dependencies. Current config remains browser-only with offline hidden, and approved guest beta is a different artifact from integrated candidate. Inspect actual hosted frontend readback and linked guides before changing evidence; do not reseal to make CI green. Note later checkpoint edits affect the broad fingerprint too.
## Failure procedure
Stop first on ambiguous result or missed gate. Do not retry an unknown write blindly. Observe current authoritative head/receipt and consent, disable new writes, revoke purpose keys, reconcile exact canary secret names, record redacted evidence and preserve existing history. Do not remove customer data or clear browser storage as a workaround. No actual activation, spending or public publication authorized by this checklist alone.

## December 11 owner local execution
Owner screenshot confirmed actual local SSL verify-full preflight PASS, three pins, three denied roles, dormant. Owner reported scoped project token read connectivity PASS and revoked-only metadata store, exact-name cleanup and rollback markers as intended (operator report, not independently observed API response). Independent read-only hosted SQL after transfer confirms all six counts zero (admission, keyring, enabled consent, mixed events, erasure reviews, active disposable sessions). Secret store transport and cleanup operator PASS; no internal provider logging proof. Next runtime import uses existing non-signing endpoint, fixed disposable account only. New local operator helper authenticates in memory, checks known enrolled identity, invokes pinned reviewed revoked transfer, locally logs out, then independently preflights dormant state; no token printed. Helper still needs syntax/mock review before live execution. No signing activation or customer writes.
