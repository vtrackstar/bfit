-- Disposable PostgreSQL subscription reconciliation fixture ONLY.
-- No actual Stripe objects, keys, network or release admission. A trusted
-- worker supplies normalized independently retrieved observations. The
-- observation sequence must eventually be assigned by a serialized server
-- reconciler; it is NOT a Stripe event timestamp or provider revision.
BEGIN;
CREATE SCHEMA bfit_billing_fixture;
REVOKE ALL ON SCHEMA bfit_billing_fixture FROM PUBLIC;
CREATE ROLE bfit_subscription_fixture_owner NOLOGIN NOINHERIT NOBYPASSRLS NOSUPERUSER NOCREATEROLE NOCREATEDB;
CREATE ROLE bfit_subscription_fixture_worker NOLOGIN;
CREATE ROLE bfit_subscription_fixture_reader NOLOGIN;
GRANT USAGE ON SCHEMA bfit_billing_fixture TO bfit_subscription_fixture_owner,bfit_subscription_fixture_worker,bfit_subscription_fixture_reader;
GRANT USAGE ON SCHEMA bfit_account TO bfit_subscription_fixture_owner;
GRANT EXECUTE ON FUNCTION bfit_account.connected_identity_inspection(uuid,uuid) TO bfit_subscription_fixture_owner;
CREATE TABLE bfit_billing_fixture.binding(
 account_id uuid PRIMARY KEY REFERENCES bfit_account.identity(account_id),
 customer_id text NOT NULL UNIQUE CHECK(customer_id ~ '^SYN-cus-[A-Za-z0-9_-]{1,100}$'),
 subscription_id text NOT NULL UNIQUE CHECK(subscription_id ~ '^SYN-sub-[A-Za-z0-9_-]{1,100}$'),
 price_id text NOT NULL CHECK(price_id ~ '^SYN-price-[A-Za-z0-9_-]{1,100}$')
);
CREATE TABLE bfit_billing_fixture.observation(
 account_id uuid PRIMARY KEY REFERENCES bfit_billing_fixture.binding(account_id),
 revision bigint NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740990),
 observed_at bigint NOT NULL, paid_through bigint NOT NULL,
 state text NOT NULL CHECK(state IN ('active','cancel-at-end','cancelled','failed','pending')),
 risk_hold boolean NOT NULL, paid boolean NOT NULL
);
CREATE TABLE bfit_billing_fixture.event(
 event_id text PRIMARY KEY CHECK(event_id ~ '^SYN-evt-[A-Za-z0-9_-]{1,100}$'),
 account_id uuid NOT NULL REFERENCES bfit_billing_fixture.binding(account_id),
 fingerprint text NOT NULL CHECK(fingerprint ~ '^[a-f0-9]{64}$')
);
REVOKE ALL ON ALL TABLES IN SCHEMA bfit_billing_fixture FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON bfit_billing_fixture.binding TO bfit_subscription_fixture_owner;
GRANT SELECT,INSERT,UPDATE ON bfit_billing_fixture.observation TO bfit_subscription_fixture_owner;
GRANT SELECT,INSERT ON bfit_billing_fixture.event TO bfit_subscription_fixture_owner;
ALTER TABLE bfit_billing_fixture.binding ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_billing_fixture.binding FORCE ROW LEVEL SECURITY;
ALTER TABLE bfit_billing_fixture.observation ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_billing_fixture.observation FORCE ROW LEVEL SECURITY;
ALTER TABLE bfit_billing_fixture.event ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_billing_fixture.event FORCE ROW LEVEL SECURITY;
CREATE POLICY fixture_owner_read ON bfit_billing_fixture.binding FOR SELECT TO bfit_subscription_fixture_owner USING(true);
CREATE POLICY fixture_owner_observation ON bfit_billing_fixture.observation TO bfit_subscription_fixture_owner USING(true) WITH CHECK(true);
CREATE POLICY fixture_owner_event ON bfit_billing_fixture.event TO bfit_subscription_fixture_owner USING(true) WITH CHECK(true);
CREATE FUNCTION bfit_billing_fixture.reconcile(
 p_event text,p_account uuid,p_customer text,p_subscription text,p_price text,
 p_revision bigint,p_observed bigint,p_through bigint,p_state text,
 p_paid boolean,p_risk boolean,p_amount integer,p_currency text,p_interval text,p_count integer,
 p_verified boolean,p_livemode boolean
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE b record;o record;e record;h text;at_time bigint;
BEGIN
 at_time:=floor(extract(epoch FROM clock_timestamp()))::bigint;
 IF p_event IS NULL OR p_event !~ '^SYN-evt-[A-Za-z0-9_-]{1,100}$' OR p_account IS NULL OR p_revision IS NULL OR p_revision NOT BETWEEN 1 AND 9007199254740990
 OR p_observed IS NULL OR p_observed NOT BETWEEN at_time-300 AND at_time
 OR p_through IS NULL OR p_through NOT BETWEEN 0 AND at_time+2678400
 OR p_state IS NULL OR p_state NOT IN ('active','cancel-at-end','cancelled','failed','pending')
 OR p_paid IS NULL OR p_risk IS NULL OR p_verified IS DISTINCT FROM true OR p_livemode IS DISTINCT FROM false
 OR p_amount IS DISTINCT FROM 499 OR p_currency IS DISTINCT FROM 'usd' OR p_interval IS DISTINCT FROM 'day' OR p_count IS DISTINCT FROM 30 THEN RETURN 'hold-invalid';END IF;
 -- Serialize event ID, then account. Same account lock namespace as sync.
 PERFORM pg_advisory_xact_lock(hashtextextended('bfit-subscription-fixture:'||p_event,0));
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 SELECT * INTO b FROM bfit_billing_fixture.binding WHERE account_id=p_account;
 IF b.account_id IS NULL OR b.customer_id IS DISTINCT FROM p_customer OR b.subscription_id IS DISTINCT FROM p_subscription OR b.price_id IS DISTINCT FROM p_price THEN RETURN 'hold-binding';END IF;
 h:=encode(sha256(convert_to(jsonb_build_array(p_account,p_customer,p_subscription,p_price,p_revision,p_observed,p_through,p_state,p_paid,p_risk,p_amount,p_currency,p_interval,p_count)::text,'UTF8')),'hex');
 SELECT * INTO e FROM bfit_billing_fixture.event WHERE event_id=p_event;
 IF e.event_id IS NOT NULL THEN RETURN CASE WHEN e.account_id=p_account AND e.fingerprint=h THEN 'duplicate' ELSE 'hold-event-conflict' END;END IF;
 SELECT * INTO o FROM bfit_billing_fixture.observation WHERE account_id=p_account;
 IF o.account_id IS NOT NULL AND (p_revision<=o.revision OR p_observed<o.observed_at) THEN RETURN 'hold-stale';END IF;
 INSERT INTO bfit_billing_fixture.event VALUES(p_event,p_account,h);
 INSERT INTO bfit_billing_fixture.observation VALUES(p_account,p_revision,p_observed,p_through,p_state,p_risk OR coalesce(o.risk_hold,false),p_paid)
 ON CONFLICT(account_id) DO UPDATE SET revision=excluded.revision,observed_at=excluded.observed_at,paid_through=excluded.paid_through,state=excluded.state,risk_hold=excluded.risk_hold,paid=excluded.paid;
 RETURN 'recorded';
END $fn$;
ALTER FUNCTION bfit_billing_fixture.reconcile(text,uuid,text,text,text,bigint,bigint,bigint,text,boolean,boolean,integer,text,text,integer,boolean,boolean) OWNER TO bfit_subscription_fixture_owner;
REVOKE ALL ON FUNCTION bfit_billing_fixture.reconcile(text,uuid,text,text,text,bigint,bigint,bigint,text,boolean,boolean,integer,text,text,integer,boolean,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_billing_fixture.reconcile(text,uuid,text,text,text,bigint,bigint,bigint,text,boolean,boolean,integer,text,text,integer,boolean,boolean) TO bfit_subscription_fixture_worker;
CREATE FUNCTION bfit_billing_fixture.grant_feature(p_account uuid,p_subject uuid,p_session uuid,p_identity bigint,p_feature text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE i jsonb;o record;at_time bigint;until_time bigint;
BEGIN
 IF p_account IS NULL OR p_subject IS NULL OR p_session IS NULL OR p_identity IS NULL OR p_feature IS NULL OR p_feature NOT IN ('historical-import','personal-reports') THEN RETURN NULL;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 i:=bfit_account.connected_identity_inspection(p_subject,p_session);
 IF i->>'accountId' IS DISTINCT FROM p_account::text OR i->>'identityRevision' IS DISTINCT FROM p_identity::text OR i->>'lifecycle' IS DISTINCT FROM 'active' THEN RETURN NULL;END IF;
 SELECT * INTO o FROM bfit_billing_fixture.observation WHERE account_id=p_account;
 at_time:=floor(extract(epoch FROM clock_timestamp()))::bigint;
 IF o.account_id IS NULL OR o.risk_hold OR NOT o.paid OR o.state NOT IN ('active','cancel-at-end') OR o.observed_at NOT BETWEEN at_time-300 AND at_time OR o.paid_through<=at_time THEN RETURN NULL;END IF;
 until_time:=least(o.paid_through,o.observed_at+300,at_time+120);
 IF until_time<=at_time OR bfit_account.connected_identity_inspection(p_subject,p_session) IS DISTINCT FROM i THEN RETURN NULL;END IF;
 RETURN jsonb_build_object('status','authorized','ownerId',p_account,'sessionBinding',p_session,'feature',p_feature,'entitlementRevision',o.revision,'checkedAtMs',at_time*1000,'validUntilMs',until_time*1000,'formats',jsonb_build_array('pdf','xlsx'),'synthetic',true,'releaseAdmission',false);
END $fn$;
ALTER FUNCTION bfit_billing_fixture.grant_feature(uuid,uuid,uuid,bigint,text) OWNER TO bfit_subscription_fixture_owner;
REVOKE ALL ON FUNCTION bfit_billing_fixture.grant_feature(uuid,uuid,uuid,bigint,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_billing_fixture.grant_feature(uuid,uuid,uuid,bigint,text) TO bfit_subscription_fixture_reader;
COMMIT;
