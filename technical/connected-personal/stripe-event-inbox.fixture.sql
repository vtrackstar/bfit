-- Disposable event inbox only. No hosted migration, Stripe secrets, raw
-- payloads, customer account mappings, grant or processing authority.
BEGIN;
CREATE ROLE bfit_billing_inbox_owner NOLOGIN NOINHERIT NOBYPASSRLS NOSUPERUSER NOCREATEROLE NOCREATEDB;
CREATE ROLE bfit_billing_inbox_gateway NOLOGIN;
CREATE ROLE bfit_billing_inbox_login LOGIN NOINHERIT NOBYPASSRLS NOSUPERUSER NOCREATEROLE NOCREATEDB PASSWORD 'disposable_billing_inbox_only';
GRANT bfit_billing_inbox_gateway TO bfit_billing_inbox_login;
GRANT USAGE ON SCHEMA bfit_billing_fixture TO bfit_billing_inbox_owner,bfit_billing_inbox_gateway;
CREATE TABLE bfit_billing_fixture.provider_inbox(
 provider_account text NOT NULL CHECK(provider_account='acct_fixture'),
 event_id text NOT NULL CHECK(event_id ~ '^evt_fixture_[A-Za-z0-9_]{1,100}$'),
 event_type text NOT NULL, created bigint NOT NULL CHECK(created BETWEEN 0 AND 9007199254740991),
 resource_type text NOT NULL, resource_id text NOT NULL,
 fingerprint text NOT NULL CHECK(fingerprint ~ '^[a-f0-9]{64}$'),
 queued_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(provider_account,event_id)
);
ALTER TABLE bfit_billing_fixture.provider_inbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_billing_fixture.provider_inbox FORCE ROW LEVEL SECURITY;
REVOKE ALL ON bfit_billing_fixture.provider_inbox FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT ON bfit_billing_fixture.provider_inbox TO bfit_billing_inbox_owner;
CREATE POLICY inbox_owner_read ON bfit_billing_fixture.provider_inbox FOR SELECT TO bfit_billing_inbox_owner USING(provider_account='acct_fixture');
CREATE POLICY inbox_owner_insert ON bfit_billing_fixture.provider_inbox FOR INSERT TO bfit_billing_inbox_owner WITH CHECK(provider_account='acct_fixture');
CREATE FUNCTION bfit_billing_fixture.inbox_enqueue(p_account text,p_event text,p_type text,p_created bigint,p_resource text,p_id text,p_hash text,p_live boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE e record;prefix text;expected text;hold constant jsonb:='{"status":"review-required","durable":false,"releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_billing_inbox_login' OR p_account IS DISTINCT FROM 'acct_fixture' OR p_event IS NULL OR p_event!~'^evt_fixture_[A-Za-z0-9_]{1,100}$' OR p_type IS NULL OR p_created IS NULL OR p_created NOT BETWEEN 0 AND floor(extract(epoch FROM clock_timestamp()))::bigint+300 OR p_resource IS NULL OR p_id IS NULL OR p_hash IS NULL OR p_hash!~'^[a-f0-9]{64}$' OR p_live IS DISTINCT FROM false THEN RETURN hold;END IF;
 prefix:=CASE
 WHEN p_type IN ('checkout.session.completed','checkout.session.async_payment_succeeded','checkout.session.async_payment_failed','checkout.session.expired') AND p_resource='checkout.session' THEN 'cs_test_fixture_'
 WHEN p_type IN ('customer.subscription.created','customer.subscription.updated','customer.subscription.deleted','customer.subscription.paused','customer.subscription.resumed') AND p_resource='subscription' THEN 'sub_fixture_'
 WHEN p_type IN ('invoice.paid','invoice.payment_failed') AND p_resource='invoice' THEN 'in_fixture_'
 WHEN p_type='charge.refunded' AND p_resource='charge' THEN 'ch_fixture_'
 WHEN p_type='charge.dispute.created' AND p_resource='dispute' THEN 'dp_fixture_'
 WHEN p_type='radar.early_fraud_warning.created' AND p_resource='radar.early_fraud_warning' THEN 'issfr_fixture_' ELSE NULL END;
 IF prefix IS NULL OR p_id!~('^'||prefix||'[A-Za-z0-9_]{1,100}$') THEN RETURN hold;END IF;
 -- All string fields are constrained above; exact compact JSON matches the
 -- ingress SHA256 tuple, not provider event order or raw payload.
 expected:=encode(sha256(convert_to(format('["%s","%s","%s",%s,"%s","%s"]',p_account,p_event,p_type,p_created,p_resource,p_id),'UTF8')),'hex');
 IF expected IS DISTINCT FROM p_hash THEN RETURN hold;END IF;
 -- Bounded disposable inbox. Lock covers both duplicate and capacity check.
 PERFORM pg_advisory_xact_lock(hashtextextended('bfit-billing-inbox-fixture:'||p_account,0));
 SELECT * INTO e FROM bfit_billing_fixture.provider_inbox WHERE provider_account=p_account AND event_id=p_event;
 IF e.event_id IS NOT NULL THEN
  IF e.fingerprint<>p_hash OR e.event_type<>p_type OR e.created<>p_created OR e.resource_type<>p_resource OR e.resource_id<>p_id THEN RETURN hold;END IF;
  RETURN jsonb_build_object('status','duplicate','eventId',p_event,'fingerprint',p_hash,'durable',false,'releaseAdmission',false);
 END IF;
 IF (SELECT count(*) FROM bfit_billing_fixture.provider_inbox)>=1000 THEN RETURN hold;END IF;
 INSERT INTO bfit_billing_fixture.provider_inbox(provider_account,event_id,event_type,created,resource_type,resource_id,fingerprint) VALUES(p_account,p_event,p_type,p_created,p_resource,p_id,p_hash);
 RETURN jsonb_build_object('status','queued','eventId',p_event,'fingerprint',p_hash,'durable',false,'releaseAdmission',false);
END $fn$;
ALTER FUNCTION bfit_billing_fixture.inbox_enqueue(text,text,text,bigint,text,text,text,boolean) OWNER TO bfit_billing_inbox_owner;
REVOKE ALL ON FUNCTION bfit_billing_fixture.inbox_enqueue(text,text,text,bigint,text,text,text,boolean) FROM PUBLIC,anon,authenticated,service_role,bfit_subscription_fixture_worker,bfit_subscription_fixture_reader;
GRANT EXECUTE ON FUNCTION bfit_billing_fixture.inbox_enqueue(text,text,text,bigint,text,text,text,boolean) TO bfit_billing_inbox_gateway;
CREATE FUNCTION bfit_billing_fixture.inbox_read(p_account text,p_event text,p_hash text) RETURNS jsonb LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT jsonb_build_object('status','inbox-observed','eventId',event_id,'fingerprint',fingerprint,'releaseAdmission',false)
 FROM bfit_billing_fixture.provider_inbox
 WHERE session_user::text='bfit_billing_inbox_login' AND p_account='acct_fixture' AND provider_account=p_account AND event_id=p_event AND fingerprint=p_hash;
$fn$;
ALTER FUNCTION bfit_billing_fixture.inbox_read(text,text,text) OWNER TO bfit_billing_inbox_owner;
REVOKE ALL ON FUNCTION bfit_billing_fixture.inbox_read(text,text,text) FROM PUBLIC,anon,authenticated,service_role,bfit_subscription_fixture_worker,bfit_subscription_fixture_reader;
GRANT EXECUTE ON FUNCTION bfit_billing_fixture.inbox_read(text,text,text) TO bfit_billing_inbox_gateway;
COMMIT;
