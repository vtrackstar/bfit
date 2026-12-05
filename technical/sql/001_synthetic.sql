PRAGMA foreign_keys = ON;
CREATE TABLE catalog (
 family TEXT NOT NULL CHECK(family IN ('program','video')),
 product_key TEXT NOT NULL,
 catalog_version TEXT NOT NULL,
 service_id TEXT,
 currency TEXT NOT NULL CHECK(currency='USD'),
 price_cents INTEGER NOT NULL CHECK(typeof(price_cents)='integer' AND price_cents>0),
 weeks INTEGER,
 credits INTEGER,
 source_status TEXT NOT NULL,
 sales_enabled INTEGER NOT NULL DEFAULT 0 CHECK(sales_enabled=0),
 PRIMARY KEY(family,product_key,catalog_version),
 CHECK((family='program' AND weeks IS NOT NULL AND weeks>0 AND credits IS NULL) OR
       (family='video' AND weeks IS NULL AND credits IS NOT NULL AND credits>0))
);
CREATE TABLE synthetic_orders (
 order_id TEXT PRIMARY KEY CHECK(order_id LIKE 'SYN-%'),
 family TEXT NOT NULL,
 product_key TEXT NOT NULL,
 catalog_version TEXT NOT NULL,
 quote_cents INTEGER NOT NULL CHECK(typeof(quote_cents)='integer' AND quote_cents>0),
 currency TEXT NOT NULL CHECK(currency='USD'),
 environment TEXT NOT NULL DEFAULT 'synthetic' CHECK(environment='synthetic'),
 FOREIGN KEY(family,product_key,catalog_version) REFERENCES catalog(family,product_key,catalog_version)
);
CREATE TABLE synthetic_payments (
 order_id TEXT PRIMARY KEY REFERENCES synthetic_orders(order_id),
 event_id TEXT NOT NULL UNIQUE CHECK(event_id LIKE 'SYN-%'),
 payment_ref TEXT NOT NULL UNIQUE CHECK(payment_ref LIKE 'SYN-%'),
 captured_cents INTEGER NOT NULL CHECK(typeof(captured_cents)='integer' AND captured_cents>0),
 refunded_cents INTEGER NOT NULL CHECK(typeof(refunded_cents)='integer' AND refunded_cents BETWEEN 0 AND captured_cents),
 fee_cents INTEGER NOT NULL CHECK(typeof(fee_cents)='integer' AND fee_cents>=0),
 currency TEXT NOT NULL CHECK(currency='USD')
);
CREATE TRIGGER match_quote BEFORE INSERT ON synthetic_payments
WHEN NOT EXISTS (SELECT 1 FROM synthetic_orders o WHERE o.order_id=NEW.order_id AND o.quote_cents=NEW.captured_cents AND o.currency=NEW.currency)
BEGIN SELECT RAISE(ABORT,'payment must match quote'); END;
CREATE TRIGGER immutable_quote BEFORE UPDATE ON synthetic_orders
BEGIN SELECT RAISE(ABORT,'synthetic order snapshots immutable'); END;
CREATE TRIGGER immutable_payment BEFORE UPDATE ON synthetic_payments
BEGIN SELECT RAISE(ABORT,'synthetic payment snapshots immutable'); END;
CREATE TABLE synthetic_work (
 work_id TEXT PRIMARY KEY CHECK(work_id LIKE 'SYN-%'),
 order_id TEXT NOT NULL REFERENCES synthetic_orders(order_id),
 stage TEXT NOT NULL CHECK(stage IN ('intake','authoring','delivery','correction','review','admin')),
 minutes INTEGER NOT NULL CHECK(typeof(minutes)='integer' AND minutes>=0)
);
CREATE VIEW synthetic_order_metrics AS
WITH work AS (SELECT order_id, SUM(minutes) AS minutes FROM synthetic_work GROUP BY order_id)
SELECT o.order_id,o.family,o.product_key,o.environment,
 p.captured_cents AS gross_cents,p.refunded_cents,p.fee_cents,
 p.captured_cents-p.refunded_cents-p.fee_cents AS net_receipts_cents,
 w.minutes AS fulfillment_minutes,
 CASE WHEN w.minutes>0 THEN 60.0*(p.captured_cents-p.refunded_cents-p.fee_cents)/w.minutes END AS net_receipts_cents_per_hour
FROM synthetic_orders o LEFT JOIN synthetic_payments p USING(order_id) LEFT JOIN work w USING(order_id);
