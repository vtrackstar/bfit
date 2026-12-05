-- Isolated synthetic schema, never run on a production database.
CREATE SCHEMA bfit_synthetic;
CREATE TABLE bfit_synthetic.batches (
 revision bigint PRIMARY KEY CHECK(revision>0),
 digest text NOT NULL UNIQUE,
 manifest jsonb NOT NULL
);
CREATE TABLE bfit_synthetic.offers (
 revision bigint REFERENCES bfit_synthetic.batches,
 service_key text, family text NOT NULL CHECK(family IN ('program','video','coaching')),
 price_cents bigint NOT NULL CHECK(price_cents>0), credits integer,
 PRIMARY KEY(revision,service_key)
);
CREATE TABLE bfit_synthetic.orders (
 revision bigint, order_id text, service_key text NOT NULL,
 payment_ref text NOT NULL, gross_cents bigint NOT NULL CHECK(gross_cents>0),
 refund_cents bigint NOT NULL CHECK(refund_cents BETWEEN 0 AND gross_cents),
 fee_cents bigint CHECK(fee_cents>=0),
 PRIMARY KEY(revision,order_id), UNIQUE(revision,payment_ref),
 FOREIGN KEY(revision,service_key) REFERENCES bfit_synthetic.offers
);
CREATE TABLE bfit_synthetic.subscriptions (
 revision bigint, subscription_id text, service_key text NOT NULL,
 locked_monthly_cents bigint NOT NULL CHECK(locked_monthly_cents>0),
 status text NOT NULL CHECK(status IN ('active','ended','paused')),
 PRIMARY KEY(revision,subscription_id),
 FOREIGN KEY(revision,service_key) REFERENCES bfit_synthetic.offers
);
CREATE TABLE bfit_synthetic.invoices (
 revision bigint, invoice_id text, subscription_id text NOT NULL,
 payment_ref text NOT NULL, gross_cents bigint NOT NULL CHECK(gross_cents>0),
 refund_cents bigint NOT NULL CHECK(refund_cents BETWEEN 0 AND gross_cents),
 fee_cents bigint CHECK(fee_cents>=0),
 PRIMARY KEY(revision,invoice_id), UNIQUE(revision,payment_ref),
 FOREIGN KEY(revision,subscription_id) REFERENCES bfit_synthetic.subscriptions
);
CREATE TABLE bfit_synthetic.credit_events (
 revision bigint, event_id text, order_id text NOT NULL, sequence integer NOT NULL CHECK(sequence>0),
 kind text NOT NULL CHECK(kind IN ('reserve','release','consume')),
 units integer NOT NULL CHECK(units>0),
 PRIMARY KEY(revision,event_id), UNIQUE(revision,order_id,sequence),
 FOREIGN KEY(revision,order_id) REFERENCES bfit_synthetic.orders
);
CREATE TABLE bfit_synthetic.marketing (
 revision bigint REFERENCES bfit_synthetic.batches, campaign_id text,
 qualified integer NOT NULL CHECK(qualified>=0), minutes integer NOT NULL CHECK(minutes>=0),
 spend_cents bigint CHECK(spend_cents>=0), PRIMARY KEY(revision,campaign_id)
);
CREATE TABLE bfit_synthetic.training (
 revision bigint REFERENCES bfit_synthetic.batches, case_id text, plan_version text,
 order_id text NOT NULL, planned_minutes integer NOT NULL CHECK(planned_minutes>=0),
 actual_minutes integer CHECK(actual_minutes>=0),
 PRIMARY KEY(revision,case_id,plan_version),
 FOREIGN KEY(revision,order_id) REFERENCES bfit_synthetic.orders
);
CREATE TABLE bfit_synthetic.expenses (
 revision bigint REFERENCES bfit_synthetic.batches, expense_id text,
 category text NOT NULL CHECK(category IN ('software','insurance','admin','other')),
 cents bigint NOT NULL CHECK(cents>=0), PRIMARY KEY(revision,expense_id)
);
CREATE INDEX order_service_idx ON bfit_synthetic.orders(revision,service_key);
CREATE INDEX invoice_subscription_idx ON bfit_synthetic.invoices(revision,subscription_id);
CREATE INDEX training_order_idx ON bfit_synthetic.training(revision,order_id);
CREATE VIEW bfit_synthetic.receipts AS
 SELECT revision,gross_cents,refund_cents,fee_cents FROM bfit_synthetic.orders
 UNION ALL SELECT revision,gross_cents,refund_cents,fee_cents FROM bfit_synthetic.invoices;
