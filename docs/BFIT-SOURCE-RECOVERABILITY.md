# BFit source recoverability and cross-chat continuity standard
Source: December 11, 2026 operational candidate, reconciled for human handoffs December 21. This is a recovery procedure, not evidence of current access, commercial approval, hosted parity, or a new release.

## Required storage and retrieval

GitHub main and reviewed branches are canonical for public website/app source, standards, decisions and tests. Keep private paid-program content, client records, live checkout maps, credentials and private Drive identifiers out of public GitHub. Use the existing owner-controlled private Google Drive recovery archive for original release files and recovery artifacts, not a new duplicate folder. Keep native business trackers in their existing Sheets; database and payment records remain in their authorized providers. ChatGPT Library/chat attachments and temporary sandboxes are convenience copies only.

For each important deliverable, before calling it complete:
1. Record its filename, version/date, applicable source commit, authoritative storage location, owner/workstream, lifecycle status (draft/tested/approved/hosted), and whether a private dependency is needed.
2. Save original bytes (HTML/ZIP/XLSX etc.) without converting or reformatting. Maintain a private manifest alongside private archives with stable Drive file IDs, byte lengths and SHA-256 hashes; retain superseded versions. Public records must not include private locations or data.
3. Retrieve via an independent connector read, not a search result or the original chat file. Compare bytes/hash with the saved original, inspect archive contents where relevant, and record date, environment, exact outcome and unresolved access. For a native Doc/Sheet, verify identity and usable content via the relevant read connector instead.
4. Before deployment, compare approved release artifact to hosted readback when supported. Never claim hosted verification from a source file. For Tiiny, owner performs manual upload; preserve the prior version for rollback.
5. Recheck important artifact retrieval in the existing recurring ecosystem/infrastructure review. Report only actual results: VERIFIED, METADATA ONLY, BLOCKED, or NOT TESTED. If blocked, look for exact alternate original in the established archive or approved provider; never silently substitute obsolete content or fabricate access. Request owner action only if necessary, and name the exact missing artifact. Do not expand sharing to public or request secrets.

## Historical evidence and current status

The full December 11 evidence history is retained in [PR #142](https://github.com/vtrackstar/bfit/pull/142) at [exact source commit](https://github.com/vtrackstar/bfit/blob/85ba11ce15b5802901bfdae73e9290afd0169c6e/docs/BFIT-SOURCE-RECOVERABILITY.md). Those dated storefront, provider, browser, and operational observations are not current claims and have not been revalidated here. Consult the [canonical current-state index](BFIT-CURRENT-STATE.md) and actual current provider records for live status. Do not transplant historical candidate terms, checkout state, approval gates or private operational details into current release instructions. Keep private archive identifiers and sensitive evidence in owner-controlled storage. No new archive, scheduled task, provider change or spending is authorized.

Use the [security and recovery handoff](developer/SECURITY-AND-RECOVERY.md) for role access, recovery and offboarding. A handoff is incomplete if the receiving human cannot independently retrieve required source artifacts with appropriate access; record unresolved permissions as blockers for that assignment, not unrelated guest releases.
