# BFit business operations — isolated implementation handoff
Prepared December 6, 2026. Owner requested preparation while the paid-program infrastructure and new-product chats finish. **Design only; activation paused.** No public UI, provider, workbook, scheduler, catalog, price, customer or shared source changes. All tests in this handoff are NOT RUN unless explicitly identified as historical evidence. The repository is public: no customer data, private file IDs, provider mappings, credentials, actual revenue or proprietary paid workouts.

## Start here
1. [Implementation specification](IMPLEMENTATION-SPEC.md) — dependency gates, sequencing, ownership, execution and rollback.
2. [Data and workbook contract](DATA-AND-WORKBOOK-CONTRACT.md) — verified existing schema, identity, evidence and safe write boundary.
3. [Acceptance matrix](ACCEPTANCE-MATRIX.md) — predeclared fictional and private owner-only verification cases.
4. [Business intelligence and scaling](BI-AND-SCALING.md) — metrics, workbook pivot design, current modules and decision gates.
5. [Dependency and release register](DEPENDENCY-AND-RELEASE-REGISTER.md) — blockers and exact restart checklist.

Read existing ../MASTER-IMPLEMENTATION-SPEC.md and ../IMPLEMENTATION-AND-RELEASE-GATES.md when PR #96 merges; its acceptance matrix retains authority for training support, reward and customer artifacts. Apply ../../../docs/BFIT-TECHNICAL-AND-SCALABILITY-STANDARD.md, ../../../docs/BFIT-ECOSYSTEM-CHANGE-ASSURANCE-STANDARD.md and current evidence, safety, privacy and language standards. Reconcile latest owner decisions; do not use this document to authorize changes to agreed services.

## Scope boundaries
This workstream owns business payment reconciliation, commercial ledger, operational exceptions, receipt/time metrics and owner reporting. PR #96 owns customer tracking and support/reward interfaces, including shared claim/enrollment components; PR #97 owns new-program content and release proposal. Offline educational Hub remains independent except for shared navigation regression checks. This handoff does not modify any of their files. Do not build another scheduler, notification claim store, customer tracker, order ledger or product catalog. Existing 36 offerings and current live checkout flow remain unchanged; new products, if eventually approved, are integrated by exact new canonical IDs only.

Keep Excel/PivotTables, SQL and Python as the default. Existing free-compatible Zapier event/mail bridge stays enabled. No new paid subscription, API hosting, extra Zap steps or backend migration without explicit owner approval. Owner reviews suitability, programming, delivery, refunds and commercial activation. Nothing in this branch sends mail, charges, updates a form, writes a workbook or publishes a feature.
