# BFit — ecosystem release readiness, December 10
Scope: account/offline release B, read-only commercial reconciliation. Existing independent commerce and free guest training remain unchanged. This is not permission to deploy.

## Current evidence
- Previous active 21517f4d passed five workflows; consolidated 0f702e5f currently qualifying (four of five workflows passed at readback; final mobile outstanding).
- Actual hosted authentication passed; isolated private all-family sync, consent retry, export, restore review, erasure, backup reconciliation and bounded codec passed. Secure restricted TLS connection not yet tested. Actual sandbox probe role provisioned NOLOGIN, catalog verified, no existing permissions changed. Handoff: BFIT-HOSTED-RESTRICTED-CONNECTION-HANDOFF.md.
- Current Workspace Manager metadata modified 2026-12-10T19:43:27Z; four tabs. Queue A1:H40 has six requests: three APPLIED, one BLOCKED, two PREVIEWED; all commands HOLD. Inventory A1:H350 returned 128 rows including headers, three family questionnaires; recorded accepting responses. General fitness selector and help contain Bodyweight Strength; physical development selector contains Build Your Muscle, Hypertrophy and Body Recomposition. Inventory is a manager snapshot, NOT direct live form submission or verification of publication. No customer responses accessed.
- Programming Lab metadata modified 2026-12-05T16:36:15Z; Commercial program map A1:L40 still 28 populated offering rows. None of the three newer offering keys bodyweight-strength, hypertrophy, body-recomposition found in the canonical map. Questionnaire routing evidence does not establish plan/template/service ID or fulfillment readiness.
- Prior Pass 8 readback (Dec 8): Stripe 39 product records, 36 active, 37 links, 34 active; exact product/price/link offering-key alignment. Not re-read this batch; do not present as current live counts. Previously identified three inactive historical programs and three newer keys remain a mapping discrepancy until the authoritative acquisition register is reviewed. No title matching, renumbering, price change or entitlement inference.

## Release dependency matrix
| Gate | Current evidence | Required next evidence | Blocks B? |
|---|---|---|---|
| Guest/local training | Prior all-nine local regression | Latest exact candidate and real-device acceptance | Yes |
| Account/session | Actual QA bearer + revocation | Restricted TLS, locked provider entry, actual all-nine hosted read/write | Yes |
| Export/restore | Isolated nine-family export/review | Actual hosted payload integrity, native destination check, explicit consent | Yes |
| Deletion/backup | Isolated erasure, signed ledger | Actual data inventory, operator authentication, retention and restore procedure | Yes |
| BI/training data | Native training history; prior synthetic adapter tests | Privacy-safe authoritative event feed, deduplication, deletion propagation; unknown not zero | Basic personal history yes; broader business BI not an A/B blocker |
| Commercial | Prior provider key reconciliation and current manager snapshot | Approved new service mappings, route/fulfillment readback, accepted rights | No; separate C |
| Real device | Browser/installed regression | Physical-device closed beta, rollback evidence | Yes |
| Public admission | No admission | Owner review of exact release artifact and gate evidence | Yes |

## Data-boundary rules
Use stable offering and program IDs, not titles. Distinguish questionnaire structure, response, payment, fulfilled delivery, consent, personal training history and derived aggregates. Do not copy raw customer response, health, workout or contact records into business dashboards, GitHub or public app package. Business reporting can consume purpose-limited approved aggregates; do not derive consent or entitlement from checkout alone. Track source version, freshness, dedupe/replay, excluded/missing counts and deletion propagation; hold unpublished feeds rather than displaying zero. Do not connect new accounts, edit forms, change prices, add customer data or automate deletion on this audit. Actual business analytics feeds not verified connected; no complete ecosystem integration claim.

## Critical path
1. Secure owner provisioning (dedicated password, CA, host and digest, secret storage; no chat values).
2. Verify effective restricted connection and logging through real pooler; disable and clean up probe.
3. Qualify actual private provider entry and signed synchronization against disposable QA only.
4. Real hosted recovery/privacy, operational quotas and physical-device CBT; then open beta/public review.
No added spend or live customer changes. Do not keep expanding isolated checks to avoid step 1.
