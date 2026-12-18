# BFit program delivery integration: importer, purchases, Coach Mode and Team Mode

**Status:** architecture decision / implementation plan only  
**Branch base:** importer PR #216 head `68f926ea173a770ab361a44bb7a99d950c21e170`  
**Release boundary:** this document does not enable accounts, cloud sync, paid entitlements, Coach Mode, Team Mode, or production deployment.

## 1. Product decision

Build one program lifecycle with multiple entry points and delivery destinations. Do not build separate importer pipelines for Personal, Coach, and Team.

- **Program source:** Coach Bryan-authored workout, imported spreadsheet/document, generated workout, or purchased BFIT catalog program.
- **Review and approval:** every source is normalized into the same reviewable program candidate. Source rows, cells, document notes, and unclassified material retain provenance. A coach explicitly resolves holds, checks native compatibility, and approves a version.
- **Program library:** approved versions become reusable program releases. They are not tied to one person's Personal history.
- **Purchase/order:** a purchase record is commercial evidence. It is not itself a program, assignment, or proof of delivery.
- **Assignment/delivery:** an approved release is assigned to a person or a team cohort. Each recipient has their own assignment and progress.
- **Execution:** Personal, Client/Athlete, and Coach/Team views consume the same compatible program/session contract, but write separate person-scoped workout history.

This supports the owner's stated first workflow: Coach Bryan can import and review a purchased program on behalf of the customer. The customer should not have to operate the importer.

## 2. Canonical lifecycle

`source -> import draft -> review -> approved program release -> order/eligibility check -> assignment -> recipient delivery -> execution -> individual progress/review`

The order and program branches meet at assignment. They must not be collapsed into one record.

### Core records (future persistent schema)

| Record | Purpose | Important relationships |
|---|---|---|
| `program_source` | Original upload, authored input, generated output, or catalog reference; provenance and source hash | One source can create multiple draft revisions |
| `program_draft` | Normalized candidate with unresolved rows/holds and review state | Belongs to source; never executable |
| `program_release` | Immutable coach-approved program version and compatibility metadata | Derived from one approved draft; referenced by assignments |
| `product_offer` | Storefront product identity, price/terms version, fulfillment model | Can point to one or more eligible releases |
| `order` | Buyer, offer, accepted terms snapshot, amount/currency, processor reference, payment/refund/dispute state | One order can authorize a defined quantity/scope of assignments |
| `recipient` | Client/athlete identity and access boundary | May belong to one or more teams over time |
| `team` / `team_membership` | Coach-managed group and dated roster membership | Team assignment fans out to member assignments |
| `program_assignment` | Who receives which release, by whom, when, and under what entitlement | References release, recipient, optional order, optional team assignment |
| `workout_history` | Actual sessions/sets/feedback, keyed to one recipient and assignment | Never shared between team members |
| `delivery_receipt` | Evidence of delivery/acceptance/import, not just a button click | References assignment and recipient |

Use stable IDs, immutable release versions, explicit status transitions, timestamps, actor IDs, and append-only correction events. Do not overwrite a purchased or previously assigned program when the source changes.

## 3. Repository audit: reuse boundaries

The existing repository audit does **not** show a production Coach/Team persistence layer that can safely receive real customer assignments:

- `technical/sql/010_programming.sql` is a small synthetic dose-bookkeeping fixture, not a program/release schema.
- `technical/sql/012_coach_registry.sql` stores explicitly synthetic decision records and immutable test fixtures; it is not a coach account or client registry.
- `technical/sql/015_product_lifecycle.sql` and `technical/bfit/product_lifecycle.py` are disposable synthetic product/commitment simulations, not the commercial order ledger or a fulfillment service.
- `technical/bfit/coach_registry.py` is explicitly fictional and does not confer actual owner approval.
- The existing private Personal `programs.mjs` screen and local-store adapter manage the current device's Personal library. They are not a coach-owned library or multi-recipient database.

Therefore, reuse the importer’s normalized program contract and validation logic, but do not promote these synthetic fixtures into live customer records or attach Coach/Team behavior to Personal local storage. The first Coach library requires its own real persistence and access-control design, migrations, audit trail, and tests. Team Mode then builds on recipient-scoped assignments and dated roster snapshots. This is a deliberate boundary, not a reason to duplicate the parser.

## 4. Importer integration

### Current verified boundary
The current importer work is a **Personal local-import beta**. Its program candidate contract explicitly returns `assignment: null`, `execution: null`, `saveAuthorized: false`, and `executionAuthorized: false`. The private rehearsal work is separate from the public guest app. The existing Personal store adapter is not a Coach/Team repository.

### Required shared seam
Extract/retain the review pipeline as a pure intake service:

1. Read CSV/TSV/XLSX/DOCX (and later additional formats) within bounded parser limits.
2. Preserve raw source rows/cells, document notes, ordering, and source provenance.
3. Assemble sessions and map supported execution metrics.
4. Surface ambiguous or unsupported content for explicit coach resolution.
5. Validate the normalized program candidate against a versioned shared program contract.
6. Require explicit coach approval before producing an immutable release.
7. Hand the release to a destination adapter: Personal library, Coach library, or Team assignment workflow.

Do not let the parser write directly to Personal, Coach, or Team storage. Do not silently turn unclassified rows into executable exercises. Do not make a source file itself an executable workout.

### Shared source categories

The normalized contract distinguishes file imports, manual Coach-authored workouts, generated workouts, and purchased BFIT catalog programs through source provenance. They share the same review, compatibility, approval, release, and destination lifecycle. Purchase verification remains a separate order/eligibility step; it does not bypass coach approval. Catalog-derived programs retain a stable internal catalog key and revision in the program source record; buyer identity, payment references, and order evidence remain separate commercial records and are never copied into the portable workout package. The current one-workout manual builder supports strength, speed/power, conditioning, mobility, and mixed sessions. Running plans remain on the file-import path until distance, pace, interval, and recovery prescriptions have an appropriate native execution model; do not translate those prescriptions into repetitions.

### First implementation seam
Keep the current Personal adapter unchanged for its beta. Add a separate `coach-program-library` adapter only after the shared contract and release tests are defined. The Coach adapter stores coach-owned drafts/releases, not in the current device's Personal records. The Team adapter references approved releases; it does not copy and fork the programming definition per athlete.

## 5. Purchased BFIT workouts: first release and later automation

### First release: coach-assisted fulfillment
1. Customer chooses a paid program on the storefront and completes the existing purchase/contact process.
2. Coach Bryan checks the order/payment and the exact accepted product/terms outside BFit's app runtime.
3. During beta, Coach Bryan verifies the purchase in the existing payment/order source and keeps only the minimum order-to-recipient reference in secure business records outside the app. There is no in-app order ledger or entitlement service yet. Do not put card data, private customer contact, or payment credentials in GitHub or program files.
4. Coach Bryan imports or authors the program, resolves review holds, checks the release, and approves it.
5. Coach Bryan creates an assignment for the customer and delivers it using the available beta handoff.
6. Record delivery and any correction against the original order and release version.

For the guest-only beta, if recipient accounts/cloud sync are still disabled, the honest handoff is a customer-specific portable program package that the customer imports into Personal, or a supervised on-device import. A save on Coach Bryan's device does **not** place the program on the customer's device. The app must clearly show which handoff is available; never imply cross-device sync.

**Current implementation status:** the branch has pure release and recipient-package candidate/validation contracts, stable catalog-key/revision provenance, a bounded 2 MB JSON codec for the `.bfitprogram` format, and a recipient-side adapter that prepares a validated package as a Personal explicit-save candidate. A browser adapter prepares downloadable packages and validates incoming files with strict UTF-8 and size/extension checks. A separate Personal recipient page now provides a file picker, displays the received program and its source prescriptions, requires explicit recipient acceptance, requires an explicit tracking-method selection for each movement, and offers a separate local save action. The recipient page is included in the private beta package candidate. The browser adapter has a focused CI test step; full private-package/browser qualification must pass on the latest exact head before this work is treated as qualified. This recipient page is a guest/local-device handoff only: it does not authenticate the recipient, verify purchase, prove assignment, or deliver to another account. The Coach UI for approving/exporting packages, authenticated owner/customer accounts, assignment persistence, and automatic delivery remain unimplemented. Package creation requires explicit coach attestations that recipient content and retained source content were privacy-reviewed. The codec does not automatically redact names or other sensitive text embedded in raw source cells/notes. Do not treat a portable file as proof of purchase, authenticated assignment, or automatic data scrubbing.

### Later: automated payment and entitlement
Integrate Stripe only after the order/terms/fulfillment contract, webhook verification, refund/dispute behavior, idempotency, and recipient identity are implemented and tested. Verify processor event authenticity and reconcile amount, currency, product, and order ID. An order can create an entitlement; an entitlement can authorize assignment; neither may auto-approve unsafe or incompatible program content. Repeated webhook delivery must not create duplicate orders or assignments. Refund, dispute, cancellation, expiry, and replacement need explicit policy and audit events.

## 6. Coach Mode

Coach Mode is the authoring, review, assignment, and oversight workspace.

- Maintain a coach-owned library of draft and approved program releases.
- Import a new plan or choose an existing release.
- Review source mapping, session boundaries, exercise compatibility, duration, safety holds, and coach notes.
- Assign a release to an individual recipient with a start date, schedule, and optional coaching context.
- See each recipient's own completion, set history, readiness/feedback, and review needs.
- Make changes by creating a new release or assignment revision; preserve the history of what the athlete actually received.
- Allow the coach to make a customer-specific copy/variation where needed, with lineage to the original release.

Coach Mode must not use the coach's Personal workout history as the client database. Coach-owned templates, recipient assignments, and coach's own training are separate domains.

## 7. Team Mode

Team Mode is a group assignment and monitoring layer over the same approved program releases.

- Create a team, season/group context, and dated roster.
- Choose an approved release and create a team assignment.
- Snapshot the eligible roster at assignment time, then create one individual assignment per athlete. Later roster changes must not silently rewrite historical assignments.
- Support team-wide schedule and approved team-level substitutions, with individual overrides recorded separately.
- Keep each athlete's workout history, readiness, notes, and progress private to that athlete and authorized coach roles.
- Provide team-level views only for permitted aggregate/operational data (assigned session, completion/attendance, and coach-approved performance summaries).
- Support JV/varsity or other subgroups as filters/cohorts without duplicating the underlying program.
- Preserve per-athlete differences, absences, modified sessions, and rain/space substitutions as explicit events rather than changing the shared source plan.

A Team assignment is a parent grouping of individual assignments, not one shared athlete record. A team-wide program edit creates a new release or team-assignment revision and requires a clear policy for existing athletes.

## 8. Access and privacy model

- **Owner/admin:** manages offers, coach accounts, and operational exceptions.
- **Coach:** manages only assigned clients/teams and authorized program releases.
- **Athlete/client:** reads their own assignments and writes their own training history.
- **Team staff:** receives only explicitly granted roster and operational permissions.
- **Public guest:** continues to use local Personal features only; no implied account, purchase entitlement, or Coach/Team access.

Enforce access server-side once cloud identity exists. Client-side hidden tabs are not authorization. Minimize personal data in program records; keep identity/contact/payment data in restricted systems. Team members must never be able to enumerate another athlete's private notes or records.

## 9. Delivery modes

Implement in this order:

1. **Manual supervised handoff:** Coach Bryan reviews and approves; customer imports a portable package into their own Personal library, or the coach assists on the customer's device. This is a transfer, not sync.
2. **Authenticated assignment inbox:** when accounts and cloud storage are approved, the customer signs in and sees a pending assignment; accepting it imports the approved release into their Personal library and records a delivery receipt.
3. **Coach/Team assignment:** Coach Mode assigns releases to clients; Team Mode fans out assignments to the roster. Athlete/Client mode consumes their own assignments.
4. **Purchase automation:** verified payment events create entitlements and eligible pending assignments, subject to coach approval and recipient matching.

The portable package must include schema version, release ID/version, program definition, compatibility requirements, source provenance needed for audit, and a non-sensitive order/assignment reference where appropriate. It must exclude other customers, coach private notes, payment credentials, internal intake answers, and unrelated source material. Import must preview, validate, detect duplicates, and require explicit acceptance before saving. Do not call a package cryptographically trusted unless it is actually authenticated and integrity-verified.

## 10. Implementation phases and gates

### Phase A — finish Personal importer beta
- Exact-head parser/browser qualification and private rehearsal pass.
- Physical iPhone acceptance and explicit release approval remain required.
- Do not enable Coach/Team, accounts, cloud sync, or paid entitlements as part of this phase.

### Phase B — shared program contract and coach library
- Define a stable shared schema from the existing Personal contract without changing Personal storage semantics.
- Add pure validation, versioning, release fingerprint, and compatibility tests.
- Add coach-owned local/private draft and release library, separate from Personal.
- Add export/import package round-trip tests, duplicate handling, and no-cross-customer-data tests.
- No cloud sync or payment automation.

### Phase C — individual Coach Mode assignment
- Define recipient identity, coach-client relationship, assignment status, and per-recipient history.
- Implement authenticated server-side access and assignment inbox before any multi-device delivery claim.
- Test revocation, re-assignment, program revision, deleted/changed roster membership, and offline behavior.

### Phase D — Team Mode
- Implement teams, dated roster snapshots, cohort assignment fan-out, individual assignment records, subgroup filters, attendance, substitutions, and role/privacy checks.
- Test that team-level updates never overwrite individual completed history or leak private athlete data.

### Phase E — paid fulfillment automation
- Implement verified Stripe events, immutable accepted terms, entitlement mapping, refunds/disputes, idempotent assignment creation, and operational reconciliation.
- Keep manual coach review and release approval even when payment is automated.

## 11. Acceptance criteria

- One imported or coach-authored release can be assigned to Personal, one client, or a team without re-parsing or manually duplicating the program.
- The same release version is identifiable across all destinations.
- A customer purchase never becomes an assignment to the wrong person.
- Coach-side import never masquerades as a save on the customer's device.
- Team assignment creates individual assignment IDs and isolated history for every athlete.
- Program updates are versioned; prior prescriptions and completed sessions remain auditable.
- Ambiguous/unclassified source rows remain non-executable until coach review.
- Offline execution does not require a live network after a recipient has legitimately received the program.
- Duplicate import, payment event, or assignment request is idempotent.
- Public guest release remains independent and guest-only until a separate approved account/Coach/Team release.

## 12. Explicit non-goals for this slice

No live checkout, Stripe webhook, account creation, cloud sync, production assignment, team roster import, automatic program generation, autonomous progression, automatic prescription, or production deployment. This document records the target architecture and work sequence only.
