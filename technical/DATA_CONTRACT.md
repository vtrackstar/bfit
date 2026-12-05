# Synthetic contract v1
Catalog primary key: (family, product_key, catalog_version). Program product keys from items[].id, service IDs from items[].serviceId (null stays null); group duration/price unless item overrides. Review key from prices[].sku, credit count from prices[].credits; no invented service IDs. All projected rows have sales_enabled=0 regardless of source status. Coaching S10/S11 remains a private workbook reconciliation task, not copied into this projection. Do not infer 36 live products from 28 program candidates + 6 review SKUs + 2 coaching tiers.
Money: integer cents and explicit USD; order quote snapshots are immutable in intent. Payment reference and event ID unique; exact full payment only in this prototype; partial payments, chargebacks, refunds with provider evidence and subscription events are future contracts. Refund and processor fee fields in the synthetic fixture are observed values, never inferred. Net receipts = captured cents - recorded refunds - recorded fees; not profit or MRR. Order-level view avoids multiplying revenue by work-log rows. Workload is minutes logged by stage; no log = NULL, not zero. Revenue per hour is NULL if unknown or zero.
Operational readiness is a pure illustrative gate. No automatic transitions, payment invites, safety clearance, authoring or delivery. A hold or unknown blocks, trusted review/payment flags require explicit True and version match; this is NOT verification of a real source. Catalog availability and legal activation must be separately reviewed. No real customer data is accepted.
Future contracts: subscription MRR, credit reservation/consumption/release with expiry, idempotent webhook inbox, append-only state transitions, identity and consent, private intake and program version, approved coaching rule/evidence registry, delivery attempt, retention, anonymized reporting. Before production reconcile actual schemas and exact IDs, preserve original workbook history, document authoritative systems and enforce role-based access.

## Training data extension
See TRAINING_DATA.md and SQL 011; fictional versioned plan records and separate observations. Stable exercise IDs and hashes, no aggregation across unlike units, context, or plan versions. No new private source or real-data integration.

## Production design draft
See production/001_contract_draft.sql and production/openapi.draft.json; not executed or deployed. Existing private authorities preserved. See CONSOLIDATED_CLOSEOUT.md for remaining integration and verification.

## Synthetic snapshot ingestion
See DATA_ENGINEERING.md and SQL 014. Strict allowlisted fictional pilot-order/work data, versioned snapshots, unknown costs preserved, transactional rollback; no actual integration.
