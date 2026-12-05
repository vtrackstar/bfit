-- Synthetic measurement fixture only; not a new commercial ledger.
PRAGMA foreign_keys=ON;
CREATE TABLE pilot_orders (
 order_id TEXT PRIMARY KEY CHECK(order_id LIKE 'SYN-%'),
 service_id TEXT NOT NULL CHECK(service_id IN('S13','S14','S15','S16')),
 quote_cents INTEGER NOT NULL CHECK(quote_cents>0),
 gross_cents INTEGER NOT NULL CHECK(gross_cents=quote_cents),
 refund_cents INTEGER NOT NULL CHECK(refund_cents BETWEEN 0 AND gross_cents),
 fee_cents INTEGER NOT NULL CHECK(fee_cents>=0),
 payment_ref TEXT UNIQUE NOT NULL CHECK(payment_ref LIKE 'SYN-%'),
 delivered INTEGER NOT NULL CHECK(delivered IN(0,1))
);
CREATE TABLE stage_observations (
 order_id TEXT NOT NULL REFERENCES pilot_orders(order_id),
 stage TEXT NOT NULL CHECK(stage IN('fit','intake','authoring','review','delivery','correction','followup')),
 minutes INTEGER NOT NULL CHECK(minutes>=0), PRIMARY KEY(order_id,stage)
);
CREATE VIEW pilot_order_metrics AS
WITH work AS (
 SELECT order_id,COUNT(*) observed_stages,SUM(minutes) logged_minutes FROM stage_observations GROUP BY order_id
)
SELECT o.*,o.gross_cents-o.refund_cents-o.fee_cents net_receipts_cents,
 COALESCE(w.observed_stages,0) observed_stages,w.logged_minutes,
 CASE WHEN o.delivered=1 AND w.observed_stages=7 THEN w.logged_minutes END complete_fulfillment_minutes
FROM pilot_orders o LEFT JOIN work w USING(order_id);
