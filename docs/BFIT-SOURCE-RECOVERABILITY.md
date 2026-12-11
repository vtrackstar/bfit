# BFit source recoverability and cross-chat continuity standard
2026-12-11 — operational candidate, no live provider or app changes.

## Required storage and retrieval

GitHub main and reviewed branches are canonical for public website/app source, standards, decisions and tests. Keep private paid-program content, client records, live checkout maps, credentials and private Drive identifiers out of public GitHub. Use the existing private Google Drive folder named "BFit — Source Recovery Archives" for original release files and recovery artifacts, not a new duplicate folder. Keep native business trackers in their existing Sheets; database and payment records remain in their authorized providers. ChatGPT Library/chat attachments and temporary sandboxes are convenience copies only.

For each important deliverable, before calling it complete:
1. Record its filename, version/date, applicable source commit, authoritative storage location, owner/workstream, lifecycle status (draft/tested/approved/hosted), and whether a private dependency is needed.
2. Save original bytes (HTML/ZIP/XLSX etc.) without converting or reformatting. Maintain a private manifest alongside private archives with stable Drive file IDs, byte lengths and SHA-256 hashes; retain superseded versions. Public records must not include private locations or data.
3. Retrieve via an independent connector read, not a search result or the original chat file. Compare bytes/hash with the saved original, inspect archive contents where relevant, and record date, environment, exact outcome and unresolved access. For a native Doc/Sheet, verify identity and usable content via the relevant read connector instead.
4. Before deployment, compare approved release artifact to hosted readback when supported. Never claim hosted verification from a source file. For Tiiny, owner performs manual upload; preserve the prior version for rollback.
5. Recheck important artifact retrieval in the existing recurring ecosystem/infrastructure review. Report only actual results: VERIFIED, METADATA ONLY, BLOCKED, or NOT TESTED. If blocked, look for exact alternate original in the established archive or approved provider; never silently substitute obsolete content or fabricate access. Request owner action only if necessary, and name the exact missing artifact. Do not expand sharing to public or request secrets.

## Initial evidence (2026-12-11)

- GitHub public source read/write verified through staged website PR #141; no app files changed by this operational record.
- Google Drive private recovery archive folder is reachable through direct folder fetch. An older storefront HTML (174607 bytes) was retrieved as original HTML, not native Docs conversion. Latest sealed local evidence ZIP (5125499 bytes, 89 entries) was retrieved; locally calculated SHA-256 matches Drive metadata. No storefront-named entry found in that ZIP; this does not establish recovery of live storefront.
- Latest owner-identified storefront file: BFit-Storefront-Brand-Identity.html (178431 bytes, Library metadata dated Dec 7 ET). Library raw-byte retrieval returned "does not have an authorized raw-byte materialization path." Drive search located older versions, not this exact file. Status BLOCKED. Do not use an older storefront for production edits. Owner can place exact original into existing private recovery archive folder once; verify exact bytes and record privately before editing. Actual Tiiny deployed bytes remain unverified.
- Current website readability PR #141 remains independent. App release, commercial checkout, Stripe, Supabase, and user data are not changed by this standard.
- Attempt to read the existing scheduled infrastructure audit via automation connector failed (404 action not found); recurring integration NOT VERIFIED. No new task created, no claim schedule changed.

## Next recovery steps
Inventory critical original files in each existing system, locate duplicates by exact hash rather than filename, retrieve and verify; record remaining owner-only items as one consolidated list. Do not move or delete source files, alter sharing, change app release state, or publish as part of this recovery audit. Confirm independent cross-chat access separately; successful read in the current chat is not a guarantee of future permissions.
