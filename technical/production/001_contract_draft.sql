-- DESIGN ONLY. Not executed against PostgreSQL, not a production migration.
-- No credentials, customer data, payment secrets or permissions provisioned.
-- Use a private isolated database and separately reviewed migration/rollback.
CREATE SCHEMA IF NOT EXISTS bfit_draft;
CREATE TABLE bfit_draft.price_version (
 service_key text NOT NULL, version text NOT NULL, currency text NOT NULL CHECK(currency='USD'),
 cents bigint NOT NULL CHECK(cents>0), billing text NOT NULL CHECK(billing IN ('monthly','one_time')),
 effective_at timestamptz NOT NULL, PRIMARY KEY(service_key,version), UNIQUE(service_key,effective_at)
);
CREATE TABLE bfit_draft.order_ref (
 order_key uuid PRIMARY KEY, service_key text NOT NULL, price_version text NOT NULL,
 scope_version text NOT NULL, terms_version text NOT NULL,
 FOREIGN KEY(service_key,price_version) REFERENCES bfit_draft.price_version(service_key,version)
);
CREATE TABLE bfit_draft.provider_event_inbox (
 environment text NOT NULL CHECK(environment='sandbox'), provider text NOT NULL,
 event_id text NOT NULL, payload_digest text NOT NULL, received_at timestamptz NOT NULL,
 PRIMARY KEY(environment,provider,event_id)
);
CREATE TABLE bfit_draft.review_event (
 event_key uuid PRIMARY KEY, order_key uuid NOT NULL REFERENCES bfit_draft.order_ref(order_key),
 event_kind text NOT NULL, evidence_ref text NOT NULL, revision_digest text NOT NULL, recorded_at timestamptz NOT NULL
);
-- No live status, identities, credit ledger, write permissions or executable payment transitions.
-- Production design requires append-only permissions, RLS/tenant isolation, retention, migration tests,
-- authenticated provider evidence, atomic reservations, event replays, backup and restore.
