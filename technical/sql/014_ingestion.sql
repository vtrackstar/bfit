PRAGMA foreign_keys=ON;
CREATE TABLE import_batches(
 version INTEGER PRIMARY KEY CHECK(version>0),
 digest TEXT NOT NULL UNIQUE,
 manifest_json TEXT NOT NULL
);
CREATE TABLE imported_orders(
 version INTEGER NOT NULL REFERENCES import_batches(version),
 order_id TEXT NOT NULL, service_id TEXT NOT NULL, payment_ref TEXT NOT NULL,
 gross_cents INTEGER NOT NULL CHECK(gross_cents>0),
 refund_cents INTEGER NOT NULL CHECK(refund_cents BETWEEN 0 AND gross_cents),
 fee_cents INTEGER CHECK(fee_cents IS NULL OR fee_cents>=0),
 PRIMARY KEY(version,order_id), UNIQUE(version,payment_ref)
);
CREATE TABLE imported_work(
 version INTEGER NOT NULL, order_id TEXT NOT NULL, stage TEXT NOT NULL,
 minutes INTEGER NOT NULL CHECK(minutes>=0),
 PRIMARY KEY(version,order_id,stage),
 FOREIGN KEY(version,order_id) REFERENCES imported_orders(version,order_id)
);
CREATE VIEW import_order_metrics AS
WITH work AS (
 SELECT version,order_id,SUM(minutes) AS minutes,COUNT(*) AS stages
 FROM imported_work GROUP BY version,order_id
)
SELECT o.*, CASE WHEN fee_cents IS NOT NULL THEN gross_cents-refund_cents-fee_cents END AS net_cents,
 w.minutes,w.stages
FROM imported_orders o LEFT JOIN work w USING(version,order_id);
CREATE TRIGGER batch_no_update BEFORE UPDATE ON import_batches BEGIN SELECT RAISE(ABORT,'immutable snapshot'); END;
CREATE TRIGGER batch_no_delete BEFORE DELETE ON import_batches BEGIN SELECT RAISE(ABORT,'immutable snapshot'); END;
CREATE TRIGGER orders_no_update BEFORE UPDATE ON imported_orders BEGIN SELECT RAISE(ABORT,'immutable snapshot'); END;
CREATE TRIGGER orders_no_delete BEFORE DELETE ON imported_orders BEGIN SELECT RAISE(ABORT,'immutable snapshot'); END;
CREATE TRIGGER work_no_update BEFORE UPDATE ON imported_work BEGIN SELECT RAISE(ABORT,'immutable snapshot'); END;
CREATE TRIGGER work_no_delete BEFORE DELETE ON imported_work BEGIN SELECT RAISE(ABORT,'immutable snapshot'); END;
