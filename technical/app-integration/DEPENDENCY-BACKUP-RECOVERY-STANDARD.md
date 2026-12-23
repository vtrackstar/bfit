# BFit dependency, backup and recovery standard — revision 1
Decision BFIT-OPS-RECOVERY-001 · 2026-12-07 · staged; not release approval.

## Verified starting references
- Main: 3e362b0f249f19289d5961ad3470bce748d1e4c9; recovery/2026-12-07-main.
- App PR112: 70a2ac2bd7e5fb0724b398d43ed4bd3d899bdd58; recovery/2026-12-07-app.
Both recovery refs compared identical (zero ahead/behind). These are same-provider Git references, not independent archives, immutable tags or verified restoration of the live Pages artifact.
- Private program folder: 11 files enumerated, including manifests, handoffs and delivery ZIPs. Contents/restoration not certified by enumeration. Never publish private references or bytes.
- Stripe live and test account availability observed; configuration exports/restoration not verified. No writes.
- Previous assembled app workflow 47937094376 passed; local-first 47937094611 failed stale-response assertion, corrected by e5edd3b8791ef7587ec9b99cb38a8091b9cd430e. Exact corrected evidence required.

## Ownership and dependency register
System | Authority | Recovery requirement | Status
--- | --- | --- | ---
Public content and source | Git main | Commit reference plus independent archive and deployment checksum | Reference verified; archive/deployed bytes pending
App | PR112 and generated artifact | Commit reference, sealed artifact, replayable build | Reference verified; final artifact pending
Storefront | Tiiny published HTML | Exact deployed bytes, source and publication procedure | Pending
Payment rights | Stripe and accepted order records | Restricted configuration inventory, reconciliation and recovery drill | Pending; never restore transactions by replaying payments
Intake | Forms | Versioned questions, routing and access | Pending
Operations | Sheets | Restricted workbook backup including formulas/validation/scripts | Pending
Private programs | Drive | Restricted manifests and checked delivery archives | Inventory observed; integrity/restore pending
Delivery | Gmail and authorized automation | Templates, rules, deduplication and receipt evidence | Pending
Automation | Apps Script and Zapier | Source/configuration and safe dry run; no replay of live sends | Pending
Community | Discord | Roles/channel/permissions configuration; bot token excluded | Pending
Training history | User local authoritative records | Explicit export, validated migration and safe recovery | Candidate only; cannot centrally back up users' devices
Optional accounts | Not provisioned | Consent, isolation, backups, deletion and recovery evidence | Future implementation gate

## Change and rollback rules
1. Keep current website, storefront, payment, intake and fulfillment operating. Do not merge app changes until exact source and dependency reconciliation. Before shared changes record commit, artifact identity, touched authorities and owner of concurrent work. Coordinate conflicting writers; do not freeze unrelated content unnecessarily.
2. Before any live transition verify independent recoverable backups of affected configuration and data; use restricted storage, least privilege, encryption where supported, no secrets/customer data in public Git. Recovery references must remain unchanged. Backups must be read back and restored in isolated environment; record scope, checksum, date, restore steps and limitations. Do not infer backup from a filename or successful copy.
3. Separate reversible static asset rollback from irreversible data migration. Preserve original source rows and holds. Never roll back training schema by deleting or silently replacing newer records. Pause incompatible operations if needed; reconcile before resuming. No replay of charges, orders, emails or fulfillment.
4. Record backup status as reference-only, copied, integrity-verified, restore-tested or unavailable. A release gate cannot pass based on a reference alone. Use existing authorized storage; owner approval before expense, sharing or production changes. Audit before every major release and after changes to providers, schema or access.
5. Keep a single versioned domain core, local guest authority and optional opt-in replication. Account and sync admission remain separately gated; existing commercial authorities unchanged.

Pass 0 partial: code references verified, private inventory observed, full business backup and restoration not demonstrated. No public deployment or additional cost authorized by this standard.
