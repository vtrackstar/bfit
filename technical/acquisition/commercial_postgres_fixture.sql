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
 route text NOT NULL, state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','sending','review','delivered'))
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

-- Reservation records are trusted preaccepted synthetic orders. No provider call is made.
CREATE TABLE commercial_fixture.reservations (
 order_id text PRIMARY KEY CHECK(order_id ~ '^SYN-[A-Za-z0-9_-]+$'),
 account_id text NOT NULL, customer_id text NOT NULL, price_id text NOT NULL,
 offer_id text NOT NULL, version text NOT NULL, amount integer NOT NULL CHECK(amount>0),
 route text NOT NULL CHECK(route IN ('general','physical','athletic','sports','mobility','conditioning','weekend','glutes','assessment-private')),
 expires_at bigint NOT NULL, idempotency_key text NOT NULL UNIQUE,
 session_id text UNIQUE, state text NOT NULL CHECK(state IN ('accepted','creating','open','review','expired'))
);
REVOKE ALL ON commercial_fixture.reservations FROM PUBLIC;
CREATE FUNCTION commercial_fixture.reserve_checkout(oid text, at_time bigint) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE q commercial_fixture.reservations%ROWTYPE;
BEGIN
 IF oid IS NULL OR oid !~ '^SYN-[A-Za-z0-9_-]{1,100}$' OR at_time IS NULL OR at_time<0 THEN RETURN 'hold-invalid'; END IF;
 SELECT * INTO q FROM commercial_fixture.reservations WHERE order_id=oid FOR UPDATE;
 IF NOT FOUND THEN RETURN 'hold-missing'; END IF;
 IF q.state='open' AND at_time<q.expires_at THEN
  IF EXISTS(SELECT 1 FROM commercial_fixture.orders WHERE order_id=oid AND state='accepted') THEN RETURN 'reuse-bound-session'; END IF;
  RETURN 'reconcile-existing-attempt';
 END IF;
 IF q.state IN ('creating','review','open') THEN RETURN 'reconcile-existing-attempt'; END IF;
 IF q.state<>'accepted' OR at_time>=q.expires_at THEN RETURN 'hold-expired'; END IF;
 UPDATE commercial_fixture.reservations SET state='creating' WHERE order_id=oid;
 RETURN 'reserved-once';
END $$;
CREATE FUNCTION commercial_fixture.bind_checkout(oid text, sid text, idem text, verified boolean, provider_expires bigint, at_time bigint) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE q commercial_fixture.reservations%ROWTYPE;
BEGIN
 IF oid IS NULL OR sid IS NULL OR oid !~ '^SYN-[A-Za-z0-9_-]{1,100}$' OR sid !~ '^SYN-[A-Za-z0-9_-]{1,100}$' OR verified IS DISTINCT FROM true OR provider_expires IS NULL OR at_time IS NULL OR at_time<0 THEN RETURN 'hold-invalid'; END IF;
 SELECT * INTO q FROM commercial_fixture.reservations WHERE order_id=oid FOR UPDATE;
 IF NOT FOUND OR idem IS DISTINCT FROM q.idempotency_key THEN RETURN 'hold-binding'; END IF;
 IF q.session_id IS NOT NULL THEN
  IF q.session_id IS DISTINCT FROM sid THEN RETURN 'hold-session-conflict'; END IF;
  RETURN CASE WHEN q.state='open' AND at_time<q.expires_at AND EXISTS(SELECT 1 FROM commercial_fixture.orders WHERE order_id=oid AND state='accepted') THEN 'reuse-bound-session' ELSE 'reconcile-existing-attempt' END;
 END IF;
 IF q.state<>'creating' THEN RETURN 'hold-state'; END IF;
 IF provider_expires>q.expires_at OR provider_expires<=at_time OR at_time>=q.expires_at THEN
  UPDATE commercial_fixture.reservations SET session_id=sid,state='review' WHERE order_id=oid;
  RETURN 'hold-expiration-review';
 END IF;
 INSERT INTO commercial_fixture.orders VALUES(q.order_id,sid,q.account_id,q.customer_id,q.price_id,q.offer_id,q.version,q.amount,q.route,'accepted');
 UPDATE commercial_fixture.reservations SET session_id=sid,state='open',expires_at=provider_expires WHERE order_id=oid;
 RETURN 'bound';
EXCEPTION WHEN unique_violation THEN RETURN 'hold-session-conflict';
END $$;
CREATE FUNCTION commercial_fixture.expire_checkout(oid text, sid text, provider_verified boolean, provider_state text, at_time bigint) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE q commercial_fixture.reservations%ROWTYPE; paid_state text;
BEGIN
 SELECT * INTO q FROM commercial_fixture.reservations WHERE order_id=oid FOR UPDATE;
 IF NOT FOUND OR q.session_id IS NULL OR sid IS DISTINCT FROM q.session_id OR provider_verified IS DISTINCT FROM true OR provider_state IS DISTINCT FROM 'expired-unpaid-terminal' OR at_time IS NULL OR at_time<q.expires_at OR q.state NOT IN ('open','review') THEN RETURN 'hold-reconcile'; END IF;
 SELECT state INTO paid_state FROM commercial_fixture.orders WHERE order_id=oid FOR UPDATE;
 IF paid_state='paid' THEN RETURN 'hold-paid'; END IF;
 UPDATE commercial_fixture.orders SET state='canceled' WHERE order_id=oid AND state='accepted';
 UPDATE commercial_fixture.reservations SET state='expired' WHERE order_id=oid;
 RETURN 'expired-confirmed';
END $$;
-- Delivery worker claims once. Unknown outcome is review, never automatic resend.
CREATE FUNCTION commercial_fixture.begin_delivery(oid text) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 -- Coordinate the delivery claim with financial reconciliation on the same order row.
 PERFORM 1 FROM commercial_fixture.orders WHERE order_id=oid AND state='paid' FOR UPDATE;
 IF NOT FOUND THEN RETURN 'hold-order-state'; END IF;
 IF EXISTS(SELECT 1 FROM commercial_fixture.financial_review WHERE order_id=oid AND review_required) THEN RETURN 'hold-financial-review'; END IF;
 UPDATE commercial_fixture.outbox SET state='sending' WHERE order_id=oid AND state='pending';
 IF FOUND THEN RETURN 'claimed-delivery'; END IF;
 RETURN 'hold-existing-delivery';
END $$;
CREATE FUNCTION commercial_fixture.finish_delivery(oid text, outcome text, verified boolean) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF outcome='confirmed-delivered' AND verified IS TRUE THEN
  UPDATE commercial_fixture.outbox SET state='delivered' WHERE order_id=oid AND state='sending';
 ELSIF outcome='unknown' THEN
  UPDATE commercial_fixture.outbox SET state='review' WHERE order_id=oid AND state='sending';
 ELSE RETURN 'hold-unverified';
 END IF;
 IF FOUND THEN RETURN 'recorded'; END IF;
 RETURN 'hold-existing-delivery';
END $$;
REVOKE ALL ON FUNCTION commercial_fixture.reserve_checkout(text,bigint), commercial_fixture.bind_checkout(text,text,text,boolean,bigint,bigint), commercial_fixture.expire_checkout(text,text,boolean,text,bigint), commercial_fixture.begin_delivery(text), commercial_fixture.finish_delivery(text,text,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION commercial_fixture.reserve_checkout(text,bigint), commercial_fixture.bind_checkout(text,text,text,boolean,bigint,bigint), commercial_fixture.expire_checkout(text,text,boolean,text,bigint), commercial_fixture.begin_delivery(text), commercial_fixture.finish_delivery(text,text,boolean) TO commercial_fixture_worker;

-- Financial snapshots are normalized synthetic provider retrieval results. No refund/payout execution.
CREATE TABLE commercial_fixture.financial_review (
 order_id text PRIMARY KEY REFERENCES commercial_fixture.orders(order_id),
 provider_revision bigint NOT NULL CHECK(provider_revision>0),
 refunded_cents integer NOT NULL CHECK(refunded_cents>=0),
 dispute_state text NOT NULL CHECK(dispute_state IN ('none','open','won','lost')),
 review_required boolean NOT NULL DEFAULT true
);
REVOKE ALL ON commercial_fixture.financial_review FROM PUBLIC;
CREATE FUNCTION commercial_fixture.reconcile_financial(oid text,sid text,customer text,revision bigint,refund_cents integer,dispute text,verified boolean) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE o commercial_fixture.orders%ROWTYPE; old commercial_fixture.financial_review%ROWTYPE;
BEGIN
 IF oid IS NULL OR oid !~ '^SYN-[A-Za-z0-9_-]{1,100}$' OR verified IS DISTINCT FROM true OR revision IS NULL OR revision<=0 OR refund_cents IS NULL OR refund_cents<0 OR dispute IS NULL OR dispute NOT IN ('none','open','won','lost') THEN RETURN 'hold-invalid'; END IF;
 SELECT * INTO o FROM commercial_fixture.orders WHERE order_id=oid FOR UPDATE;
 IF NOT FOUND OR o.state<>'paid' OR o.session_id IS DISTINCT FROM sid OR o.customer_id IS DISTINCT FROM customer OR refund_cents>o.amount THEN RETURN 'hold-order-mismatch'; END IF;
 SELECT * INTO old FROM commercial_fixture.financial_review WHERE order_id=oid;
 IF FOUND THEN
  IF revision<old.provider_revision THEN RETURN 'hold-stale'; END IF;
  IF revision=old.provider_revision THEN
   RETURN CASE WHEN old.refunded_cents=refund_cents AND old.dispute_state=dispute THEN 'duplicate-snapshot' ELSE 'hold-conflict' END;
  END IF;
  IF refund_cents<old.refunded_cents THEN RETURN 'hold-refund-regression'; END IF;
 END IF;
 -- Every nontrivial change remains in manual review, including a won dispute.
 -- A clean snapshot cannot clear a previously held order.
 IF refund_cents=0 AND dispute='none' AND COALESCE(old.review_required,false)=false THEN
  INSERT INTO commercial_fixture.financial_review VALUES(oid,revision,0,'none',false)
  ON CONFLICT(order_id) DO UPDATE SET provider_revision=EXCLUDED.provider_revision;
  RETURN 'no-financial-change';
 END IF;
 INSERT INTO commercial_fixture.financial_review VALUES(oid,revision,refund_cents,dispute,true)
 ON CONFLICT(order_id) DO UPDATE SET provider_revision=EXCLUDED.provider_revision,refunded_cents=EXCLUDED.refunded_cents,dispute_state=EXCLUDED.dispute_state,review_required=true;
 UPDATE commercial_fixture.outbox SET state='review' WHERE order_id=oid AND state IN ('pending','sending');
 RETURN 'review-recorded';
END $$;
REVOKE ALL ON FUNCTION commercial_fixture.reconcile_financial(text,text,text,bigint,integer,text,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION commercial_fixture.reconcile_financial(text,text,text,bigint,integer,text,boolean) TO commercial_fixture_worker;
