# BFit launch readiness and release gates — 2026-12-14

**Status: GUEST-ONLY BETA SCOPE SELECTED — exact-candidate requalification and owner release approval still required**  
**Primary integration review:** [PR #154](https://github.com/vtrackstar/bfit/pull/154)

This is the single release checklist for the account + Client/Athlete/Coach/Team integration work. It separates verified development checks from launch-critical production evidence.

## Release gates

| Area | Current state | Required before launch |
|---|---|---|
| Guest/local training | Existing local-first experience retained; no changes from this integration branch | Regression-test existing records, offline use, install/update and recovery on supported mobile browsers |
| Account sign-in | Canonical design selected: server-owned cookie/session (Path B); account UI and Worker routes remain inactive | Attach the reviewed runtime; finish callback, host-only cookie issuance, refresh, logout, expiry and revocation |
| Account sync | Mocked transport contract passes; no authenticated production roundtrip or remote snapshot data | Connect approved production storage adapter; explicit consent; backup/export; conflict-safe incremental transfer; two-device readback |
| Local storage | Inspected shared IndexedDB module is diagnostic (REHEARSAL=true, PUBLIC_WRITE_ADMITTED=false) | Admit a real production transaction authority and safe restore path; never write through the diagnostic fixture |
| Client/Athlete | Research fixtures and outbox/visual candidates exist | Connect to canonical athlete record authority; qualify real app navigation and save/readback |
| Coach/Team | Fail-closed gateway contract and mocked checks pass | Attach trusted session, server-owned membership/roster and canonical workout writer; enforce authorization on every operation |
| Privacy/safety | Design boundaries documented; no live transfer | Verify consent, deletion/export, retention, account recovery, least privilege and data isolation |
| Build/deploy | Preview/rehearsal configuration has known blockers; production deploy intentionally blocked | Repair reproducible build, inspect exact artifact, rehearse rollback, verify deployed health |
| Accessibility/UX | Research-branch visual evidence exists | Re-run on the exact release artifact at mobile/desktop widths, both themes, keyboard and screen-reader paths |
| Operations | No production admission in this integration PR | Owner support path, incident response, monitoring, backup/restore runbook and release notes |

## Required order

1. Freeze the exact app source/package candidate and reconcile all source seals.
2. Select one identity/session architecture using ACCOUNT-SESSION-BOUNDARY-DECISION-2026-12-14.md.
3. Admit the production local record transaction authority; keep guest/offline records as the baseline.
4. Implement account export/consent/sync/restore/revocation against that authority.
5. Connect Client/Athlete/Coach/Team to the same trusted account boundary and canonical workout ledger, while keeping role membership independently server-authorized.
6. Run end-to-end qualification on real supported browsers/devices with synthetic test accounts and disposable data. Prove no local overwrite, correct conflicts, revocation, logout and offline recovery.
7. Repair build and CI blockers; build the exact release artifact; inspect it and rehearse rollback.
8. Review privacy, accessibility, support and operational readiness; obtain explicit owner release approval.
9. Deploy in a controlled pilot, monitor, and only then widen availability.

## Evidence rules

- A mocked contract pass is not an authenticated integration pass.
- A research fixture or screenshot is not proof of production storage or app-shell integration.
- A successful Worker deployment is not proof that browser sign-in or record sync works.
- Never refresh a source fingerprint merely to make CI green; review the source diff and update the corresponding guide/evidence deliberately.
- Never merge a draft integration PR or remove a deployment block to make the status appear launch-ready.

## Current release decision

**HOLD.** PR #154 is an integration review candidate, not a release candidate. No production authenticated roundtrip, two-device sync, approved production writer, or production Coach/Team role operation is claimed. The identity architecture decision is made, but the selected runtime is still dormant and not attached to the deployed Worker or app. The diagnostic IndexedDB fixture must not receive real customer writes. Existing guest/local records and deployed assets remain untouched by this integration work.


## Owner-approved guest-only launch scope — 2026-12-14

The first public app release may proceed without account sign-in or cloud sync. This is a narrower release, not a partial account rollout.

### Included
- Personal / guest entry only; no account is required.
- The currently qualified free Personal program and nutrition paths, local progress, educational resources, and the verified training-download/offline experience.
- Records remain local to the browser or installed app context used. Users must be told that browser data loss, device loss, or switching browser/app context can make records unavailable. Export files are unencrypted and are not cloud backup or an automatic restore path.
- The app guide must clearly say that accounts and cloud sync are not available yet.

### Explicitly deferred
- Account creation, sign-in, callback, session renewal, logout/revocation, account sync, cross-device restore and conflict resolution.
- Client/Athlete connected workspaces, Coach/Team workspaces, role selection, roster, attendance, assignments and server-backed workout operations.
- Any account-backed or paid/personalized feature that depends on an authenticated identity.

The legacy account-sync route and provider function are not part of this release. Do not advertise or invoke them from the guest app. Their existence in the current Worker is not proof that account sync is qualified or that the backend route is disabled. Do not change that route or its provider as part of this guest-only release.

### Guest-only release gates, in order
1. Review every source change since the exact approved guest candidate, including guide and milestone visuals; do not refresh the source fingerprint until that review is complete.
2. Requalify the exact candidate after those source changes: site audit, purpose journeys, app shell, all included Personal program families, nutrition, local save/reload, export, offline download/open/update, and rollback behavior.
3. Verify that the guest app does not expose sign-in/account/Coach/Team controls and does not send account-sync requests during the tested guest journeys.
4. Confirm local-record disclosure, export limitations, privacy/retention wording, safety stop behavior, support route, responsive behavior, keyboard access and automated accessibility on the exact candidate.
5. Review the exact release artifact and deployment target; keep the protected QA host protected during qualification and rehearse rollback.
6. Obtain explicit owner approval for the exact artifact and public release. Only then may a separately authorized deployment change public availability.

A green synthetic account or Coach/Team contract is not a guest-release requirement. Conversely, passing the guest-only gates does not approve accounts, cloud sync, connected roles or production writes.

## Prepared guest-only Worker candidate

A new, non-deployed candidate is stored at `technical/guest-only-worker/worker.mjs`. It serves only the existing static asset binding, returns a private no-store 503 for every `/bfit/api` path (including the legacy account-sync path), and preserves the reviewed nutrition-document CSP exception only when the expected policy is present. Its focused qualification is `technical/guest-only-worker/qualification.mjs`; the Coach/Team workflow now invokes it and watches both files. This is a source candidate and mocked contract only; it has not been uploaded to Cloudflare or tested against the live Worker.

## Cloudflare guest-only rollback reference

Read-only inspection of the live Worker version history confirms the release boundary:
- Version 10, `d4ffb789-2e6a-4f14-9424-68bcdce9e32c`, was deployed by the successful local-beta release run #49210251042. That run verified the guest package bytes, security headers, three closed customer-auth/service routes, and three browser engines. Its scope was explicitly local-only, with no accounts, sync or restore.
- Version 11, `c3f5e544-3c74-43aa-9f30-98c303464359`, is annotated “Enable authenticated BFit account sync proxy to Supabase.”
- Version 12, `acfc2902-e012-4d5f-8384-952bc40a41b5`, is annotated “Account sync proxy; preserve static assets binding and existing secrets,” and is the currently assigned production version.

Therefore version 10 is the known guest-only rollback reference; versions 11 and 12 are account-proxy versions. Before a guest-only public launch, restore the guest-only Worker behavior or redeploy the exact guest package with all account API paths fail-closed, then recheck the package inventory, headers, asset readback, and API routes. Do not switch traffic as part of this preparation pass. The version-10 evidence did not explicitly test the legacy `/bfit/api/account-sync` path, so that exact path must be included in the rollback readback before calling the account API surface closed.


## Source-fingerprint reconciliation

The previous source guard compared the current integration candidate against the December 13 approved revision. A tree-level comparison was completed before refreshing the fingerprint:
- No file changes in `app/`, `guides/`, `exercise-library/`, `shared/`, or `assets/`.
- No changed or removed executable milestone pages; three removed files were advanced-tracking research notes.
- The differences inside the guard's technical directories were research-artifact cleanup and Coach/Team/backend design work, not changes to the guest app's executable source or content.
- The exact fingerprint reported by the current site audit is `21321f643faaca5748bcf6e6268ddf6aa6da74562acf3974167788ff5e5ce8b7`; the guest release record now carries that value. The approved guest revision and existing host verification remain unchanged.

This reconciliation explains why the fingerprint changed without silently treating a new app build as reviewed. The exact guest Worker candidate is separately covered by its own mocked route/CSP qualification. It has not been deployed.

## Current interpretation

The guest-only app candidate already has prior browser/offline qualification evidence and an owner-approved no-account scope. That evidence predates the subsequent guide/milestone source edits now detected by the source-fingerprint guard. The correct remaining work is to review and requalify those exact changes, not to build account sync before launch and not to bypass the guard.

### Live Worker source comparison — 2026-12-14

The current Worker script content was read directly from the Cloudflare account. Version 12 proxies only the exact `/bfit/api/account-sync` path to the Supabase function; other `/bfit/api/*` paths return 503, while static requests pass through the asset binding. The guest-only candidate removes that single proxy route and closes the entire `/bfit/api` namespace, including encoded path variants, before static asset handling. It preserves the existing nutrition CSP transformation and fails closed if the expected source CSP is absent. Focused mocked qualification now covers literal, encoded, case-variant and malformed API paths. This is a source-level comparison and mock qualification only; the candidate remains unuploaded and non-deployed.
### Required Worker routing metadata for the guest candidate

The live Worker version metadata confirms serve_directly: true and a static-routing allowlist limited to /bfit/api/* and /bfit/app/nutrition/*. A Worker-code change alone would therefore not prove that the exact API root or encoded/case-variant paths reach the guard. For the guest candidate, update the asset user_worker routing scope to /bfit/* while retaining serve_directly: true; the Worker then passes ordinary BFit app requests to ASSETS.fetch, keeps the nutrition CSP check, and blocks API path variants before asset lookup. Preserve the existing /bfit/app/* security headers and /bfit/app/install-worker.js service-worker allowance. This routing metadata must be included in the candidate readback and tested before any traffic change.
