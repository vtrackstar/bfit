# Contractor access, security and source recovery

**Human access handoff (Dec 21):** Give the named contractor only the role needed for the assignment; obtain authorization for each provider separately, demonstrate backup/recovery with synthetic or sanitized inputs, and record access owner, expiry and revocation in a private owner-controlled register. No account credentials, real student/client records, personal recovery codes, paid programs or sensitive logs in this public repo. Confirm offboarding, permission revocation and removal of local private copies. Current permissions/recovery effectiveness must be tested by the owner; not verified by this documentation review.

[Packet index](README.md) | [Current state](https://github.com/vtrackstar/bfit/blob/main/docs/BFIT-CURRENT-STATE.md)

BFit repository is public at authoring. Treat everything committed, including history, PRs, Actions logs/artifacts and deleted files, as potentially public. A documentation file must not contain customer or private paid content, secret keys, passwords, access tokens, private folder identifiers, actual account/admin IDs or sensitive exports. Public endpoint/config values are not a substitute for authorization; avoid exposing internal operational details unnecessarily.

## Owner-controlled access
Owner retains billing, account recovery, MFA and primary control of GitHub, Cloudflare, Supabase, Tiiny, Stripe, business email/Drive/Forms and automation/search accounts. A contractor should use an individually named account, time-limited least privilege and agreed scope. Never share the owner password, personal session, recovery codes or unrestricted tokens. Provider-specific access options and current plan limits must be checked when granting access; no entitlement assumptions.

| Role | Default minimum access (proposed onboarding practice) |
| --- | --- |
| Website/content editor | Public read, branch/PR contribution as needed; no live provider admin, customer data or payment access |
| App SWE | Relevant source/branch, CI logs, isolated synthetic test environment; staging credentials only if necessary |
| Database engineer | Reviewed migration source, test DB/roles, narrowly scoped read-only diagnostics when needed; no unrestricted live service key |
| Commerce/automation specialist | Owner-approved specific provider role and sandbox or read-only evidence; live payment/form changes only within explicit scope |
| Release operator | Named temporary deployment privilege for approved exact release, logged review; no blanket admin |
| Owner | Approvals, recovery, billing, permissions, business/coach decisions and final production admission |

Keep a private access register: person, purpose, systems, role, start/end, MFA, owner approval, revocation and evidence. Use repository branch protection/review and secret storage where available; do not assume configured policies. If a provider cannot grant a narrow role, use supervised owner action or isolated test, not broad password sharing.

## Secrets and privacy
Use approved provider-managed secrets/environment variables, never plaintext code, chat, commits, URLs, screenshots or logs. Maintain names/purposes of required variables without values and distinguish test/live. Review diffs for accidental credentials, customer identifiers, signed URLs and private records; synthetic fixtures only. If exposure occurs, immediately notify owner, revoke/rotate affected credentials, investigate history/logs and provider access, follow applicable incident obligations, and review history remediation. Removing a file from HEAD does not revoke a leaked secret.

Minimize health/training/intake data and protect private exports. Access control must be server-side where connected features exist; test cross-user denial and least privilege. Preserve customer data and existing terms; do not change retention/deletion policy without approval and actual verification. Do not share private paid programs, workbook/Lab, real customer questionnaires or actual video recordings via GitHub. Owner controls access on a need-to-know basis. No new analytics/tracking or provider costs without review.

## Recovery manifest — private, use existing storage
Do not create a competing archive or duplicate source tree. Use the established owner-controlled source recovery system and [source recoverability standard](../BFIT-SOURCE-RECOVERABILITY.md) (historical PR142 evidence linked there). Store private manifest with asset name, owner, authoritative location, access role, exact version/date and SHA-256 where byte-based, original/recovery copy, readback result, previous version, deployment state, backup/restore test, retention and blocker. Keep file identifiers and hashes of sensitive content private where appropriate. Public handbook links the method only.

| Recoverable asset | Verify |
| --- | --- |
| GitHub public code | Exact commit/tag, branch/PR history, clone and expected paths |
| App assembly | Exact builder inputs, lock versions, package inventory, seal and provider revision; previous compatible artifact |
| Tiiny original | Latest approved original HTML in authorized private archive, checksum and previous version; host URL alone not source proof |
| Private paid materials | Owner-controlled originals, permission and version, backup/readback; never public |
| Forms/automation/workbook/Lab | Existing authorized files/workflow versions, mapping and controlled backup; no duplicate ledger |
| Connected DB | Approved schema migration/source, encrypted owner-controlled backup and verified restore in isolation; never export raw data to repo |
| User local records | User-controlled archive and compatible recovery capability; export is not guaranteed restore |

For a missing source: search exact current filename/version and authoritative system, retrieve original bytes, compare hash and length, read independently, record status. If only older version is accessible, do not use it for a production update. Ask owner for the exact missing original or narrow access once, preserve previous versions. Do not delete/move files or alter sharing as a recovery shortcut. A successful read in one session does not guarantee future permissions. No new paid backup vendor implied.

## Offboarding
Before closing contract: hand over PR/commit, reviewed changes, instructions, exact test evidence, open gates, documented source/artifact locations and compatible rollback. Owner verifies independent access to all deliverables, provider account ownership and recovery. Revoke temporary invites, keys/tokens and roles, review active sessions, rotate any shared/possibly exposed secrets, transfer authorized assets and remove contractor-held customer copies subject to applicable retention. Preserve audit trail and verify actual revocation. No contractor owns sole copies of BFit source or essential provider recovery.

## Incident escalation
For suspected leakage, cross-account visibility, corrupted history, incorrect charge or unexpected provider access, stop risky action and notify owner through an authorized private channel. Record only sanitized evidence publicly. Contain, preserve, rotate/revoke as appropriate, recover with compatible source, verify affected systems and meet applicable obligations. Don't publicly disclose exploit steps, secrets or affected customer information.
