-- CI-only synthetic database. Never apply to hosted/production infrastructure.
CREATE SCHEMA commercial_fixture;
REVOKE ALL ON SCHEMA commercial_fixture FROM PUBLIC;
CREATE TABLE commercial_fixture.orders (
 order_id text PRIMARY KEY CHECK(order_id ~ '^SYN-[A-Za-z0-9_-]+$'),
 session_id text NOT NULL UNIQUE, account_id text NOT NULL, customer_id text NOT NULL,
 price_id text NOT NULL, offer_id text NOT NULL, version text NOT NULL,
 amount integer NOT NULL CHECK(amount>0), route text NOT NULL CHECK(route IN ('general','physical','athletic','sports','mobility','conditioning','weekend','glutes','assessment-private')),
 state text NOT NULL CHECK(state IN ('accepted','paid','canceled'))
);
CREATE TABLE commercial_fixture.events (
 event_id text PRIMARY KEY, order_id text NOT NULL REFERENCES commercial_fixture.orders(order_id),
 payload jsonb NOT NULL
);
CREATE TABLE commercial_fixture.outbox (
 order_id text PRIMARY KEY REFERENCES commercial_fixture.orders(order_id),
 route text NOT NULL, state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','review','delivered'))
);
REVOKE ALL ON ALL TABLES IN SCHEMA commercial_fixture FROM PUBLIC;
CREATE ROLE commercial_fixture_worker NOLOGIN;
CREATE ROLE commercial_fixture_browser NOLOGIN;
GRANT USAGE ON SCHEMA commercial_fixture TO commercial_fixture_worker,commercial_fixture_browser;
CREATE FUNCTION commercial_fixture.claim(e jsonb) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE o commercial_fixture.orders%ROWTYPE; previous jsonb; fingerprint jsonb;
BEGIN
 IF jsonb_typeof(e) IS DISTINCT FROM 'object' OR EXISTS (
 SELECT 1 FROM unnest(ARRAY['event_id','order_id','session_id','account_id','customer_id','price_id']) k
 WHERE jsonb_typeof(e->k) IS DISTINCT FROM 'string' OR COALESCE(e->>k,'') !~ '^SYN-[A-Za-z0-9_-]{1,100}$'
 ) THEN RETURN 'hold-invalid'; END IF;
 IF e->'verified' IS DISTINCT FROM 'true'::jsonb OR e->>'status' IS DISTINCT FROM 'complete'
 OR e->>'payment_status' IS DISTINCT FROM 'paid' OR e->>'mode' IS DISTINCT FROM 'payment'
 OR e->>'currency' IS DISTINCT FROM 'usd' OR e->'quantity' IS DISTINCT FROM '1'::jsonb
 OR (e ? 'payment_link' AND e->'payment_link' IS DISTINCT FROM 'null'::jsonb)
 OR jsonb_typeof(e->'amount') IS DISTINCT FROM 'number'
 OR COALESCE(e->>'amount','') !~ '^[1-9][0-9]{0,8}$'
 THEN RETURN 'hold-unverified'; END IF;
 fingerprint=jsonb_build_object('order_id',e->'order_id','session_id',e->'session_id','account_id',e->'account_id',
 'customer_id',e->'customer_id','price_id',e->'price_id','offer_id',e->'offer_id','version',e->'version','amount',e->'amount');
 -- Serialize event ID first, then order. Row lock coordinates distinct events for same order.
 PERFORM pg_advisory_xact_lock(hashtextextended('commercial-fixture-event:'||(e->>'event_id'),0));
 SELECT payload INTO previous FROM commercial_fixture.events WHERE event_id=e->>'event_id';
 IF FOUND THEN RETURN CASE WHEN previous=fingerprint THEN 'duplicate-event' ELSE 'hold-event-conflict' END; END IF;
 SELECT * INTO o FROM commercial_fixture.orders WHERE order_id=e->>'order_id' FOR UPDATE;
 IF NOT FOUND OR o.session_id IS DISTINCT FROM e->>'session_id'
 OR o.account_id IS DISTINCT FROM e->>'account_id' OR o.customer_id IS DISTINCT FROM e->>'customer_id'
 OR o.price_id IS DISTINCT FROM e->>'price_id' OR o.offer_id IS DISTINCT FROM e->>'offer_id'
 OR o.version IS DISTINCT FROM e->>'version' OR o.amount IS DISTINCT FROM (e->>'amount')::integer
 THEN RETURN 'hold-order-mismatch'; END IF;
 IF o.state='paid' THEN
  IF NOT EXISTS(SELECT 1 FROM commercial_fixture.outbox WHERE order_id=o.order_id) THEN RETURN 'hold-reconciliation'; END IF;
  INSERT INTO commercial_fixture.events VALUES(e->>'event_id',o.order_id,fingerprint);
  RETURN 'duplicate-order';
 END IF;
 IF o.state<>'accepted' THEN RETURN 'hold-order-state'; END IF;
 INSERT INTO commercial_fixture.events VALUES(e->>'event_id',o.order_id,fingerprint);
 UPDATE commercial_fixture.orders SET state='paid' WHERE order_id=o.order_id;
 INSERT INTO commercial_fixture.outbox(order_id,route) VALUES(o.order_id,o.route);
 RETURN 'claimed';
END $$;
REVOKE ALL ON FUNCTION commercial_fixture.claim(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION commercial_fixture.claim(jsonb) TO commercial_fixture_worker;
