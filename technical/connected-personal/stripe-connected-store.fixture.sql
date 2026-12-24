-- Disposable candidate: real Stripe-shaped customer/checkout/subscription IDs.
-- Separate from synthetic subscription ledger. No hosted migration or live mode.
BEGIN;
CREATE TABLE bfit_billing_fixture.connected_binding(
 account_id uuid PRIMARY KEY REFERENCES bfit_account.identity(account_id),
 provider_account text NOT NULL CHECK(provider_account='acct_fixture'),
 customer_id text NOT NULL UNIQUE CHECK(customer_id ~ '^cus_fixture_[A-Za-z0-9_]{1,100}$'),
 subscription_id text UNIQUE CHECK(subscription_id ~ '^sub_fixture_[A-Za-z0-9_]{1,100}$'),
 price_id text NOT NULL CHECK(price_id='price_fixture_plus')
);
CREATE TABLE bfit_billing_fixture.connected_attempt(
 account_id uuid PRIMARY KEY REFERENCES bfit_billing_fixture.connected_binding(account_id),
 attempt_id text NOT NULL UNIQUE CHECK(attempt_id ~ '^SYN-[A-Za-z0-9_-]{1,90}$'),
 integration_identifier text NOT NULL CHECK(integration_identifier ~ '^bfit-[a-z]{8}$'),
 reserved_until bigint NOT NULL,
 session_id text UNIQUE CHECK(session_id ~ '^cs_test_fixture_[A-Za-z0-9_]{1,100}$'),
 expires_at bigint
);
CREATE TABLE bfit_billing_fixture.connected_membership(
 account_id uuid PRIMARY KEY REFERENCES bfit_billing_fixture.connected_binding(account_id),
 revision bigint NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740990),
 observed_at bigint NOT NULL,paid_through bigint NOT NULL,
 state text NOT NULL CHECK(state IN ('active','cancel-at-end','cancelled','failed','pending')),
 paid boolean NOT NULL,risk_hold boolean NOT NULL
);
DO $block$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['connected_binding','connected_attempt','connected_membership'] LOOP
  EXECUTE format('ALTER TABLE bfit_billing_fixture.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE bfit_billing_fixture.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON bfit_billing_fixture.%I FROM PUBLIC,anon,authenticated,service_role',t);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE ON bfit_billing_fixture.%I TO bfit_subscription_fixture_owner',t);
  EXECUTE format('CREATE POLICY connected_owner ON bfit_billing_fixture.%I TO bfit_subscription_fixture_owner USING(true) WITH CHECK(true)',t);
 END LOOP;
END $block$;
-- Each request must still resolve current provider-verified identity.
CREATE FUNCTION bfit_billing_fixture.connected_identity_ok(a uuid,u uuid,s uuid,i bigint) RETURNS boolean
 LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT coalesce(v->>'accountId'=a::text AND v->>'identityRevision'=i::text AND v->>'lifecycle'='active',false)
 FROM (SELECT bfit_account.connected_identity_inspection(u,s) AS v) x;
$fn$;
CREATE FUNCTION bfit_billing_fixture.connected_billing_read(a uuid,u uuid,s uuid,i bigint) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 DECLARE b record;m record;n bigint;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(a::text,58241029));
 IF NOT bfit_billing_fixture.connected_identity_ok(a,u,s,i) THEN RETURN NULL;END IF;
 SELECT * INTO b FROM bfit_billing_fixture.connected_binding WHERE account_id=a;
 n:=floor(extract(epoch FROM clock_timestamp()))::bigint;
 IF b.account_id IS NULL THEN
  RETURN jsonb_build_object('verified',true,'ownerId',a,'subject',u,'sessionBinding',s,'identityRevision',i,'providerAccountId','acct_fixture','customerId',NULL,'subscriptionId',NULL,'priceId','price_fixture_plus','validUntil',n+120,'state','free','checkoutAvailable',true,'portalAvailable',false,'membership',NULL);
 END IF;
 SELECT * INTO m FROM bfit_billing_fixture.connected_membership WHERE account_id=a;
 RETURN jsonb_build_object('verified',true,'ownerId',a,'subject',u,'sessionBinding',s,'identityRevision',i,
 'providerAccountId',b.provider_account,'customerId',b.customer_id,'subscriptionId',b.subscription_id,'priceId',b.price_id,'validUntil',n+120,
 'state',CASE WHEN b.subscription_id IS NULL THEN 'free' WHEN m.account_id IS NULL THEN 'pending' ELSE m.state END,
 'checkoutAvailable',b.subscription_id IS NULL,'portalAvailable',b.subscription_id IS NOT NULL,
 'membership',CASE WHEN m.account_id IS NULL THEN NULL ELSE jsonb_build_object('durable',true,'synthetic',true,'ownerId',a,'subject',u,'sessionBinding',s,'identityRevision',i,'revision',m.revision,'observedAtMs',m.observed_at*1000,'paidThroughMs',m.paid_through*1000,'state',m.state,'paid',m.paid,'riskHold',m.risk_hold,'portalAvailable',true) END);
END $fn$;
CREATE FUNCTION bfit_billing_fixture.connected_checkout_reserve(a uuid,u uuid,s uuid,i bigint,p_attempt text,p_integration text) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 DECLARE b record;t record;n bigint;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(a::text,58241029));
 IF NOT bfit_billing_fixture.connected_identity_ok(a,u,s,i) THEN RETURN NULL;END IF;
 SELECT * INTO b FROM bfit_billing_fixture.connected_binding WHERE account_id=a;
 IF b.account_id IS NULL OR b.subscription_id IS NOT NULL THEN RETURN NULL;END IF;
 n:=floor(extract(epoch FROM clock_timestamp()))::bigint;
 SELECT * INTO t FROM bfit_billing_fixture.connected_attempt WHERE account_id=a;
 IF t.account_id IS NULL THEN
  IF p_attempt IS NULL OR p_attempt !~ '^SYN-[A-Za-z0-9_-]{1,90}$' OR p_integration IS NULL OR p_integration !~ '^bfit-[a-z]{8}$' THEN RETURN NULL;END IF;
  INSERT INTO bfit_billing_fixture.connected_attempt(account_id,attempt_id,integration_identifier,reserved_until) VALUES(a,p_attempt,p_integration,n+3600);
  SELECT * INTO t FROM bfit_billing_fixture.connected_attempt WHERE account_id=a;
 END IF;
 -- An expired or ambiguous attempt stays held until reconciled by a worker;
 -- do not create a second subscription when a prior response was lost.
 IF coalesce(t.expires_at,t.reserved_until)<=n THEN RETURN NULL;END IF;
 RETURN jsonb_build_object('ownerId',a,'customerId',b.customer_id,'attemptId',t.attempt_id,'integrationIdentifier',t.integration_identifier,'validUntil',coalesce(t.expires_at,t.reserved_until),'sessionId',t.session_id);
END $fn$;
CREATE FUNCTION bfit_billing_fixture.connected_checkout_record(a uuid,u uuid,s uuid,i bigint,p_attempt text,p_session text,p_expires bigint) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 DECLARE t record;n bigint;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(a::text,58241029));
 IF NOT bfit_billing_fixture.connected_identity_ok(a,u,s,i) THEN RETURN NULL;END IF;
 SELECT * INTO t FROM bfit_billing_fixture.connected_attempt WHERE account_id=a;
 n:=floor(extract(epoch FROM clock_timestamp()))::bigint;
 IF t.account_id IS NULL OR t.attempt_id IS DISTINCT FROM p_attempt OR p_session IS NULL OR p_session !~ '^cs_test_fixture_[A-Za-z0-9_]{1,100}$' OR p_expires IS NULL OR p_expires NOT BETWEEN n+1 AND n+86400 OR (t.session_id IS NOT NULL AND (t.session_id IS DISTINCT FROM p_session OR t.expires_at IS DISTINCT FROM p_expires)) THEN RETURN NULL;END IF;
 UPDATE bfit_billing_fixture.connected_attempt SET session_id=p_session,expires_at=p_expires WHERE account_id=a;
 RETURN jsonb_build_object('ownerId',a,'attemptId',p_attempt,'sessionId',p_session);
END $fn$;
-- Trusted reconciler ONLY: independent completed Checkout readback binds
-- the subscription to the already reserved, recorded provider session.
CREATE FUNCTION bfit_billing_fixture.connected_subscription_bind(a uuid,p_customer text,p_checkout text,p_subscription text) RETURNS boolean
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 DECLARE b record;t record;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(a::text,58241029));
 SELECT * INTO b FROM bfit_billing_fixture.connected_binding WHERE account_id=a;
 SELECT * INTO t FROM bfit_billing_fixture.connected_attempt WHERE account_id=a;
 IF b.account_id IS NULL OR b.customer_id IS DISTINCT FROM p_customer OR t.session_id IS NULL OR t.session_id IS DISTINCT FROM p_checkout OR p_subscription IS NULL OR p_subscription !~ '^sub_fixture_[A-Za-z0-9_]{1,100}$' OR (b.subscription_id IS NOT NULL AND b.subscription_id IS DISTINCT FROM p_subscription) THEN RETURN false;END IF;
 UPDATE bfit_billing_fixture.connected_binding SET subscription_id=p_subscription WHERE account_id=a;
 RETURN true;
END $fn$;
CREATE FUNCTION bfit_billing_fixture.connected_membership_commit(a uuid,p_customer text,p_subscription text,p_price text,p_base bigint,p_observed bigint,p_through bigint,p_state text,p_paid boolean,p_risk boolean,p_live boolean) RETURNS bigint
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 DECLARE b record;m record;n bigint;next_rev bigint;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(a::text,58241029));
 SELECT * INTO b FROM bfit_billing_fixture.connected_binding WHERE account_id=a;
 SELECT * INTO m FROM bfit_billing_fixture.connected_membership WHERE account_id=a;
 n:=floor(extract(epoch FROM clock_timestamp()))::bigint;
 IF b.account_id IS NULL OR b.customer_id IS DISTINCT FROM p_customer OR b.subscription_id IS NULL OR b.subscription_id IS DISTINCT FROM p_subscription OR b.price_id IS DISTINCT FROM p_price OR p_base IS DISTINCT FROM coalesce(m.revision,0) OR p_observed IS NULL OR p_observed NOT BETWEEN n-300 AND n OR p_observed<coalesce(m.observed_at,0) OR p_through IS NULL OR p_through NOT BETWEEN 0 AND n+2678400 OR p_state IS NULL OR p_state NOT IN ('active','cancel-at-end','cancelled','failed','pending') OR p_paid IS NULL OR p_risk IS NULL OR p_live IS DISTINCT FROM false OR (p_paid AND (p_state NOT IN ('active','cancel-at-end') OR p_through<=n OR p_risk)) OR (NOT p_paid AND p_through<>0) THEN RETURN NULL;END IF;
 next_rev:=coalesce(m.revision,0)+1;
 INSERT INTO bfit_billing_fixture.connected_membership VALUES(a,next_rev,p_observed,p_through,p_state,p_paid,p_risk OR coalesce(m.risk_hold,false))
 ON CONFLICT(account_id) DO UPDATE SET revision=excluded.revision,observed_at=excluded.observed_at,paid_through=excluded.paid_through,state=excluded.state,paid=excluded.paid,risk_hold=excluded.risk_hold;
 RETURN next_rev;
END $fn$;
-- Restrict callable surfaces; worker cannot impersonate browser/account reads.
DO $block$
DECLARE f text;
BEGIN
 FOREACH f IN ARRAY ARRAY['connected_identity_ok(uuid,uuid,uuid,bigint)','connected_billing_read(uuid,uuid,uuid,bigint)','connected_checkout_reserve(uuid,uuid,uuid,bigint,text,text)','connected_checkout_record(uuid,uuid,uuid,bigint,text,text,bigint)','connected_subscription_bind(uuid,text,text,text)','connected_membership_commit(uuid,text,text,text,bigint,bigint,bigint,text,boolean,boolean,boolean)'] LOOP
  EXECUTE 'ALTER FUNCTION bfit_billing_fixture.'||f||' OWNER TO bfit_subscription_fixture_owner';
  EXECUTE 'REVOKE ALL ON FUNCTION bfit_billing_fixture.'||f||' FROM PUBLIC,anon,authenticated,service_role';
 END LOOP;
END $block$;
GRANT EXECUTE ON FUNCTION bfit_billing_fixture.connected_billing_read(uuid,uuid,uuid,bigint),bfit_billing_fixture.connected_checkout_reserve(uuid,uuid,uuid,bigint,text,text),bfit_billing_fixture.connected_checkout_record(uuid,uuid,uuid,bigint,text,text,bigint) TO bfit_subscription_fixture_reader;
GRANT EXECUTE ON FUNCTION bfit_billing_fixture.connected_subscription_bind(uuid,text,text,text),bfit_billing_fixture.connected_membership_commit(uuid,text,text,text,bigint,bigint,bigint,text,boolean,boolean,boolean) TO bfit_subscription_fixture_worker;
-- Reserve provider customer creation before the external API call.
CREATE TABLE bfit_billing_fixture.customer_provision(
 account_id uuid PRIMARY KEY REFERENCES bfit_account.identity(account_id),
 attempt_id text NOT NULL UNIQUE CHECK(attempt_id ~ '^SYN-customer-[a-f0-9-]{36}$'),
 reserved_until bigint NOT NULL
);
ALTER TABLE bfit_billing_fixture.customer_provision ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_billing_fixture.customer_provision FORCE ROW LEVEL SECURITY;
REVOKE ALL ON bfit_billing_fixture.customer_provision FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT ON bfit_billing_fixture.customer_provision TO bfit_subscription_fixture_owner;
CREATE POLICY customer_provision_owner ON bfit_billing_fixture.customer_provision TO bfit_subscription_fixture_owner USING(true) WITH CHECK(true);
CREATE FUNCTION bfit_billing_fixture.connected_customer_reserve(a uuid,u uuid,s uuid,i bigint,p_attempt text) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE t record;n bigint;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(a::text,58241029));
 IF NOT bfit_billing_fixture.connected_identity_ok(a,u,s,i) OR EXISTS(SELECT 1 FROM bfit_billing_fixture.connected_binding WHERE account_id=a) THEN RETURN NULL;END IF;
 n:=floor(extract(epoch FROM clock_timestamp()))::bigint;
 SELECT * INTO t FROM bfit_billing_fixture.customer_provision WHERE account_id=a;
 IF t.account_id IS NULL THEN
  IF p_attempt IS NULL OR p_attempt !~ '^SYN-customer-[a-f0-9-]{36}$' THEN RETURN NULL;END IF;
  INSERT INTO bfit_billing_fixture.customer_provision VALUES(a,p_attempt,n+3600);
  SELECT * INTO t FROM bfit_billing_fixture.customer_provision WHERE account_id=a;
 END IF;
 -- Hold rather than create another customer if the idempotency window is uncertain.
 IF t.reserved_until<=n THEN RETURN NULL;END IF;
 RETURN jsonb_build_object('ownerId',a,'attemptId',t.attempt_id,'validUntil',t.reserved_until);
END $fn$;
CREATE FUNCTION bfit_billing_fixture.connected_customer_record(a uuid,u uuid,s uuid,i bigint,p_attempt text,p_customer text) RETURNS boolean
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE t record;b record;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(a::text,58241029));
 IF NOT bfit_billing_fixture.connected_identity_ok(a,u,s,i) THEN RETURN false;END IF;
 SELECT * INTO t FROM bfit_billing_fixture.customer_provision WHERE account_id=a;
 IF t.account_id IS NULL OR t.attempt_id IS DISTINCT FROM p_attempt OR t.reserved_until<=floor(extract(epoch FROM clock_timestamp()))::bigint OR p_customer IS NULL OR p_customer !~ '^cus_fixture_[A-Za-z0-9_]{1,100}$' THEN RETURN false;END IF;
 SELECT * INTO b FROM bfit_billing_fixture.connected_binding WHERE account_id=a;
 IF b.account_id IS NOT NULL THEN RETURN b.customer_id=p_customer;END IF;
 INSERT INTO bfit_billing_fixture.connected_binding VALUES(a,'acct_fixture',p_customer,NULL,'price_fixture_plus');
 RETURN true;
END $fn$;
ALTER FUNCTION bfit_billing_fixture.connected_customer_reserve(uuid,uuid,uuid,bigint,text) OWNER TO bfit_subscription_fixture_owner;
ALTER FUNCTION bfit_billing_fixture.connected_customer_record(uuid,uuid,uuid,bigint,text,text) OWNER TO bfit_subscription_fixture_owner;
REVOKE ALL ON FUNCTION bfit_billing_fixture.connected_customer_reserve(uuid,uuid,uuid,bigint,text),bfit_billing_fixture.connected_customer_record(uuid,uuid,uuid,bigint,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_billing_fixture.connected_customer_reserve(uuid,uuid,uuid,bigint,text),bfit_billing_fixture.connected_customer_record(uuid,uuid,uuid,bigint,text,text) TO bfit_subscription_fixture_reader;
-- Server-only bounded refresh inventory. Existing CAS remains the only writer.
CREATE FUNCTION bfit_billing_fixture.connected_due_memberships(p_after uuid,p_limit integer) RETURNS jsonb LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x."ownerId"),'[]'::jsonb) FROM (
  SELECT true AS verified,b.account_id AS "ownerId",b.provider_account AS "providerAccountId",b.customer_id AS "customerId",b.subscription_id AS "subscriptionId",b.price_id AS "priceId",coalesce(m.revision,0) AS revision
  FROM bfit_billing_fixture.connected_binding b LEFT JOIN bfit_billing_fixture.connected_membership m USING(account_id)
  WHERE b.provider_account='acct_fixture' AND b.subscription_id IS NOT NULL
   AND (p_after IS NULL OR b.account_id>p_after)
   AND NOT coalesce(m.risk_hold,false)
   AND (m.observed_at IS NULL OR m.observed_at<=floor(extract(epoch FROM clock_timestamp()))::bigint-180)
  ORDER BY b.account_id LIMIT greatest(0,least(coalesce(p_limit,0),32))
 ) x;
$fn$;
ALTER FUNCTION bfit_billing_fixture.connected_due_memberships(uuid,integer) OWNER TO bfit_subscription_fixture_owner;
REVOKE ALL ON FUNCTION bfit_billing_fixture.connected_due_memberships(uuid,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_billing_fixture.connected_due_memberships(uuid,integer) TO bfit_subscription_fixture_worker;
COMMIT;

-- Disposable transaction-time device entitlement fence. Never apply to hosted.
-- Call from the same transaction as a device write; the membership commit
-- takes the identical account advisory lock, so revision changes serialize.
BEGIN;
CREATE ROLE bfit_subscription_fixture_device_writer NOLOGIN NOINHERIT NOBYPASSRLS NOSUPERUSER NOCREATEROLE NOCREATEDB;
GRANT USAGE ON SCHEMA bfit_billing_fixture TO bfit_subscription_fixture_device_writer;
CREATE FUNCTION bfit_billing_fixture.device_membership_fence(a uuid,u uuid,s uuid,i bigint,p_revision bigint,p_feature text,p_until_ms bigint) RETURNS boolean
 LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE m record;n bigint;
BEGIN
 IF a IS NULL OR u IS NULL OR s IS NULL OR i IS NULL OR i<1 OR p_revision IS NULL OR p_revision<1 OR p_feature IS NULL OR p_feature NOT IN ('cloud-backup','cross-device-sync') OR p_until_ms IS NULL THEN RETURN false;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(a::text,58241029));
 n:=floor(extract(epoch FROM clock_timestamp())*1000)::bigint;
 IF p_until_ms<=n OR p_until_ms>n+120000 OR NOT bfit_billing_fixture.connected_identity_ok(a,u,s,i) THEN RETURN false;END IF;
 SELECT * INTO m FROM bfit_billing_fixture.connected_membership WHERE account_id=a;
 RETURN coalesce(m.revision=p_revision AND m.paid AND NOT m.risk_hold AND m.state IN ('active','cancel-at-end') AND m.observed_at*1000<=n AND m.observed_at*1000+300000>n AND m.paid_through*1000>=p_until_ms AND m.observed_at*1000+300000>=p_until_ms,false);
END $fn$;
ALTER FUNCTION bfit_billing_fixture.device_membership_fence(uuid,uuid,uuid,bigint,bigint,text,bigint) OWNER TO bfit_subscription_fixture_owner;
REVOKE ALL ON FUNCTION bfit_billing_fixture.device_membership_fence(uuid,uuid,uuid,bigint,bigint,text,bigint) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_billing_fixture.device_membership_fence(uuid,uuid,uuid,bigint,bigint,text,bigint) TO bfit_subscription_fixture_device_writer;
COMMIT;
