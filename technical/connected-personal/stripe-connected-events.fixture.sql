-- Disposable event reconciliation: commit observation and event receipt atomically.
BEGIN;
GRANT SELECT ON bfit_billing_fixture.provider_inbox TO bfit_subscription_fixture_owner;
CREATE POLICY connected_reconciler_read ON bfit_billing_fixture.provider_inbox FOR SELECT TO bfit_subscription_fixture_owner USING(provider_account='acct_fixture');
CREATE TABLE bfit_billing_fixture.connected_event_receipt(
 provider_account text NOT NULL,event_id text NOT NULL,account_id uuid NOT NULL REFERENCES bfit_billing_fixture.connected_binding(account_id),
 fingerprint text NOT NULL,revision bigint NOT NULL CHECK(revision>=0),PRIMARY KEY(provider_account,event_id),
 FOREIGN KEY(provider_account,event_id) REFERENCES bfit_billing_fixture.provider_inbox(provider_account,event_id)
);
ALTER TABLE bfit_billing_fixture.connected_event_receipt ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_billing_fixture.connected_event_receipt FORCE ROW LEVEL SECURITY;
REVOKE ALL ON bfit_billing_fixture.connected_event_receipt FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT ON bfit_billing_fixture.connected_event_receipt TO bfit_subscription_fixture_owner;
CREATE POLICY connected_receipt_owner ON bfit_billing_fixture.connected_event_receipt TO bfit_subscription_fixture_owner USING(true) WITH CHECK(true);
GRANT DELETE ON bfit_billing_fixture.connected_attempt TO bfit_subscription_fixture_owner;
CREATE FUNCTION bfit_billing_fixture.connected_event_read(e text) RETURNS jsonb LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT jsonb_build_object('providerAccountId',i.provider_account,'eventId',i.event_id,'eventType',i.event_type,'created',i.created,'resourceType',i.resource_type,'resourceId',i.resource_id,'fingerprint',i.fingerprint,'livemode',false,'processed',r.event_id IS NOT NULL,'revision',r.revision)
 FROM bfit_billing_fixture.provider_inbox i LEFT JOIN bfit_billing_fixture.connected_event_receipt r USING(provider_account,event_id)
 WHERE i.provider_account='acct_fixture' AND i.event_id=e;
$fn$;
CREATE FUNCTION bfit_billing_fixture.connected_event_binding(k text,v text) RETURNS jsonb LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT jsonb_build_object('verified',true,'ownerId',b.account_id,'providerAccountId',b.provider_account,'customerId',b.customer_id,'subscriptionId',b.subscription_id,'priceId',b.price_id,'checkoutId',t.session_id,'attemptId',t.attempt_id,'revision',coalesce(m.revision,0))
 FROM bfit_billing_fixture.connected_binding b LEFT JOIN bfit_billing_fixture.connected_attempt t USING(account_id) LEFT JOIN bfit_billing_fixture.connected_membership m USING(account_id)
 WHERE b.provider_account='acct_fixture' AND ((k='checkout' AND t.session_id=v) OR (k='subscription' AND b.subscription_id=v));
$fn$;
CREATE FUNCTION bfit_billing_fixture.connected_event_finish(e text,h text,a uuid,c text,s text,checkout text,base bigint,observed bigint,through_time bigint,st text,paid boolean,risk boolean,expired boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE q record;b record;t record;old record;n bigint;rev bigint;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('bfit-connected-event:'||e,0));
 SELECT * INTO q FROM bfit_billing_fixture.provider_inbox WHERE provider_account='acct_fixture' AND event_id=e;
 IF q.event_id IS NULL OR q.fingerprint IS DISTINCT FROM h THEN RETURN NULL;END IF;
 SELECT * INTO old FROM bfit_billing_fixture.connected_event_receipt WHERE provider_account='acct_fixture' AND event_id=e;
 IF old.event_id IS NOT NULL THEN
  IF old.account_id IS DISTINCT FROM a OR old.fingerprint IS DISTINCT FROM h THEN RETURN NULL;END IF;
  RETURN jsonb_build_object('status','processed','eventId',e,'revision',old.revision);
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(a::text,58241029));
 SELECT * INTO b FROM bfit_billing_fixture.connected_binding WHERE account_id=a;
 SELECT * INTO t FROM bfit_billing_fixture.connected_attempt WHERE account_id=a;
 IF b.account_id IS NULL OR b.customer_id IS DISTINCT FROM c OR expired IS NULL THEN RETURN NULL;END IF;
 IF expired THEN
  IF q.resource_type<>'checkout.session' OR q.resource_id IS DISTINCT FROM checkout OR t.session_id IS DISTINCT FROM checkout OR b.subscription_id IS NOT NULL OR s IS NOT NULL OR base<>0 THEN RETURN NULL;END IF;
  DELETE FROM bfit_billing_fixture.connected_attempt WHERE account_id=a;
  rev:=0;
 ELSE
  IF q.resource_type='checkout.session' THEN
   IF q.resource_id IS DISTINCT FROM checkout OR t.session_id IS DISTINCT FROM checkout THEN RETURN NULL;END IF;
   -- Exception on failure rolls back the entire transaction, including bind.
   IF NOT bfit_billing_fixture.connected_subscription_bind(a,c,checkout,s) THEN RAISE EXCEPTION 'binding held';END IF;
  ELSIF b.subscription_id IS DISTINCT FROM s OR (q.resource_type='subscription' AND q.resource_id IS DISTINCT FROM s) THEN RETURN NULL;
  END IF;
  rev:=bfit_billing_fixture.connected_membership_commit(a,c,s,b.price_id,base,observed,through_time,st,paid,risk,false);
  IF rev IS NULL THEN RAISE EXCEPTION 'membership CAS held';END IF;
 END IF;
 INSERT INTO bfit_billing_fixture.connected_event_receipt VALUES('acct_fixture',e,a,h,rev);
 RETURN jsonb_build_object('status','processed','eventId',e,'revision',rev);
END $fn$;
DO $block$
DECLARE f text;
BEGIN
 FOREACH f IN ARRAY ARRAY['connected_event_read(text)','connected_event_binding(text,text)','connected_event_finish(text,text,uuid,text,text,text,bigint,bigint,bigint,text,boolean,boolean,boolean)'] LOOP
  EXECUTE 'ALTER FUNCTION bfit_billing_fixture.'||f||' OWNER TO bfit_subscription_fixture_owner';
  EXECUTE 'REVOKE ALL ON FUNCTION bfit_billing_fixture.'||f||' FROM PUBLIC,anon,authenticated,service_role';
  EXECUTE 'GRANT EXECUTE ON FUNCTION bfit_billing_fixture.'||f||' TO bfit_subscription_fixture_worker';
 END LOOP;
END $block$;
CREATE FUNCTION bfit_billing_fixture.connected_pending_events(p_after text,p_limit integer) RETURNS jsonb LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT coalesce(jsonb_agg(event_id ORDER BY event_id),'[]'::jsonb) FROM (
  SELECT i.event_id FROM bfit_billing_fixture.provider_inbox i
  LEFT JOIN bfit_billing_fixture.connected_event_receipt r USING(provider_account,event_id)
  WHERE i.provider_account='acct_fixture' AND r.event_id IS NULL AND (p_after IS NULL OR i.event_id>p_after)
  ORDER BY i.event_id LIMIT greatest(0,least(coalesce(p_limit,0),32))
 ) x;
$fn$;
ALTER FUNCTION bfit_billing_fixture.connected_pending_events(text,integer) OWNER TO bfit_subscription_fixture_owner;
REVOKE ALL ON FUNCTION bfit_billing_fixture.connected_pending_events(text,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_billing_fixture.connected_pending_events(text,integer) TO bfit_subscription_fixture_worker;
COMMIT;
