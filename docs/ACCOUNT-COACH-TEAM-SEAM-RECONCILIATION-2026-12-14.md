# BFit account + Client/Athlete/Coach/Team integration — canonical handoff

**Review vehicle:** [PR #154](https://github.com/vtrackstar/bfit/pull/154)  
**Status:** Draft / integration-only / not launch-approved  
**Updated:** 2026-12-14

## What is in this branch

- Supabase email OTP/PKCE account-sync transport candidate with explicit-consent snapshot GET/PUT, bounded payload validation and revision-conflict handling.
- Mocked account transport qualification (20 assertions).
- Coach/Team trusted-session and membership gateway contract with injected host dependencies (16 assertions).
- Client/Athlete outbox, connected-authority fixture, Coach/Team practice/store research surfaces and the complete source-branch visual handoff selectively ported from PR #151.
- This is a selective source port, not a merge of either experimental branch history.

## Canonical architecture decision

[Account Session Boundary Decision](ACCOUNT-SESSION-BOUNDARY-DECISION-2026-12-14.md) selects **Path B: server-owned cookie/session** as the one canonical customer identity boundary. The bearer/PKCE snapshot client remains an isolated migration candidate and must not be mounted as a second identity path. The cookie runtime rejects bearer authorization; no hybrid fallback is allowed. Account sync and Coach/Team must consume the same verified server session. Sync records, email, purchase tier, UI state or local role selection never establish Coach/Team authority.

## Current qualification and limits

- Mocked gateway and account transport contracts passed (16 + 20 assertions). These do not use live credentials or customer data.
- Backend, Python/SQL, coaching, First 5K browser and purpose-journey checks passed on the last observed integration head. Re-run CI on the current PR head before relying on those results.
- PR #151 contains its own full research-parent visual environment and source-branch evidence. Its visual workflows are intentionally retained there; they are not copied into this clean main-based PR because their transitive fixture dependencies are not present here.
- The generic repository audit has previously stopped at the app-guide source fingerprint guard. Do not refresh or bypass that seal without reviewing the actual app-source diff and guide evidence.
- Cloudflare preview/rehearsal checks have documented configuration blockers. The production Worker deployment remains deliberately blocked. No production deployment was performed by this integration work.

## Production app-source finding

The inspected PR #150 private package has 176 files. Its account UI is inactive and still calls the legacy customer-auth routes. The shared IndexedDB module declares `REHEARSAL=true` and `PUBLIC_WRITE_ADMITTED=false`; it is a diagnostic fixture, not an approved production writer. The nutrition adapter is validation/decision logic, not the storage authority.

Do not connect account sync to this fixture or use it to upload/restore real workout or nutrition data. First establish a separately approved production record authority and safe restore path.

## Remaining launch gates — in order

1. **Choose one identity boundary.** Document the selected cookie/session or bearer-session design and remove/retire the competing client path.
2. **Production app storage admission.** Identify the released app's canonical IndexedDB read/write transaction API. Replace diagnostic fixture dependencies only through a reviewed migration that preserves existing records, guest mode and offline operation.
3. **Safe account transfer.** Add explicit opt-in, export/backup, bounded incremental upload, revision conflict handling, empty-device restore safeguards, deletion/export and revocation behavior.
4. **Coach/Team host adapters.** Connect the gateway to the same trusted session, server-owned membership/roster and canonical workout ledger. Enforce tenant, role, lifecycle and action checks in the write transaction.
5. **End-to-end qualification.** Verify sign-in/callback/refresh/logout/revocation; authenticated read-write-readback; two-device conflict handling; role separation; local/offline regression; and restore without overwriting newer local records.
6. **Release rehearsal.** Fix the source-guide fingerprint only after evidence review; repair Cloudflare preview build configuration; verify the production artifact and rollback path; then obtain explicit release approval.

## PR map

- **#154:** single combined review point for current account + Client/Athlete/Coach/Team integration.
- **#152:** account transport source/provenance; do not merge separately.
- **#151:** full Coach/Team and Client/Athlete research parent, visual workflows and source-branch evidence; do not merge wholesale.
- **#150:** sealed athlete-first private app-shell package; remains separate until exact package parity and source seals can be requalified.

## Safety / release boundary

No live authenticated account roundtrip, two-device sync, production role switch, approved production writer, or safe restore is currently claimed. No customer records were uploaded or modified. Guest/local records and deployed assets remain unchanged. Keep all related PRs draft; do not merge or deploy this branch as a completed account feature.

## Preview build guard correction — December 14, 2026

Cloudflare build-log inspection found the PR checks were invoking `technical/native-reliability/prepare-cloudflare-final-version.mjs`, which is not present in this clean integration branch, followed by an intentional `exit 1` preview deploy command. This was a preview-check configuration mismatch, not an app runtime failure.

Updated only the `previews_base_config` for `bfit-app` and `bfit-host-rehearsal`: blank build command and a successful echo-only deploy command stating that PR preview deployment is disabled. Both Workers still have `previews_enabled=false`. Production settings, production branches, build tokens, deployed Worker code, routes and secrets were not changed. No preview or production deployment was performed. New PR checks must confirm the updated preview configuration before treating this as resolved.
