-- Atomic receipt and membership update regression on actual disposable PG.
BEGIN;
UPDATE bfit_account.customer_release_gate SET restricted_trial_approval_digest=repeat('a',64),restricted_trial_expires=now()+interval '1 hour';
UPDATE bfit_account.identity SET lifecycle='active' WHERE account_id='44444444-4444-4444-8444-444444444444';
INSERT INTO bfit_billing_fixture.connected_binding VALUES('44444444-4444-4444-8444-444444444444','acct_fixture','cus_fixture_owner',NULL,'price_fixture_plus');
INSERT INTO bfit_billing_fixture.connected_attempt VALUES('44444444-4444-4444-8444-444444444444','SYN-first','bfit-abcdefgh',floor(extract(epoch FROM now()))::bigint+3600,'cs_test_fixture_owner',floor(extract(epoch FROM now()))::bigint+3600);
INSERT INTO bfit_billing_fixture.provider_inbox(provider_account,event_id,event_type,created,resource_type,resource_id,fingerprint) VALUES
 ('acct_fixture','evt_fixture_worker_checkout','checkout.session.completed',floor(extract(epoch FROM now()))::bigint,'checkout.session','cs_test_fixture_owner',repeat('a',64)),
 ('acct_fixture','evt_fixture_worker_refund','charge.refunded',floor(extract(epoch FROM now()))::bigint,'charge','ch_fixture_owner',repeat('b',64));
CREATE FUNCTION public.cw_assert(p boolean,l text) RETURNS void LANGUAGE plpgsql AS $fn$ BEGIN IF p IS DISTINCT FROM true THEN RAISE EXCEPTION 'event worker: %',l; END IF; END $fn$;
CREATE FUNCTION public.cw_finish(e text,h text,base bigint,risk boolean) RETURNS jsonb LANGUAGE sql AS $fn$ SELECT bfit_billing_fixture.connected_event_finish(e,h,'44444444-4444-4444-8444-444444444444','cus_fixture_owner','sub_fixture_owner','cs_test_fixture_owner',base,floor(extract(epoch FROM transaction_timestamp()))::bigint,CASE WHEN risk THEN 0 ELSE floor(extract(epoch FROM transaction_timestamp()))::bigint+2592000 END,CASE WHEN risk THEN 'pending' ELSE 'active' END,NOT risk,risk,false) $fn$;
SET ROLE bfit_subscription_fixture_worker;
SELECT public.cw_assert(bfit_billing_fixture.connected_event_read('evt_fixture_worker_checkout')->>'processed'='false','unprocessed inbox');
SELECT public.cw_assert(bfit_billing_fixture.connected_event_binding('checkout','cs_test_fixture_owner')->>'revision'='0','reserved checkout');
SELECT public.cw_assert(public.cw_finish('evt_fixture_worker_checkout',repeat('f',64),0,false) IS NULL,'wrong fingerprint');
SELECT public.cw_assert(public.cw_finish('evt_fixture_worker_checkout',repeat('a',64),0,false)->>'revision'='1','atomic first activation');
SELECT public.cw_assert(public.cw_finish('evt_fixture_worker_checkout',repeat('a',64),0,false)->>'revision'='1','same receipt replay');
SELECT public.cw_assert(bfit_billing_fixture.connected_event_binding('subscription','sub_fixture_owner')->>'revision'='1','owned subscription');
SELECT public.cw_assert(public.cw_finish('evt_fixture_worker_refund',repeat('b',64),1,true)->>'revision'='2','risk observation');
SELECT public.cw_assert(bfit_billing_fixture.connected_event_read('evt_fixture_worker_refund')->>'processed'='true','receipt persisted');
RESET ROLE;
SELECT public.cw_assert((SELECT count(*) FROM bfit_billing_fixture.connected_event_receipt)=2 AND (SELECT revision=2 AND risk_hold AND NOT paid FROM bfit_billing_fixture.connected_membership),'two events, two revisions, risk held');
ROLLBACK;
SELECT 'PASS atomic connected event receipt, first checkout binding, duplicate and risk revocation';
