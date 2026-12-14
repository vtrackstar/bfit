# BFit launch readiness and release gates — 2026-12-14

**Status: NOT READY FOR PUBLIC APP RELEASE**  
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
