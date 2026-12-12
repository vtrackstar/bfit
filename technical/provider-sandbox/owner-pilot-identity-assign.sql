-- psql only. Execute only after independently confirming the edge-configured
-- owner UUID/email and owner approval. Never enable either admission switch.
-- No user identities or secrets are committed or printed.
\set ON_ERROR_STOP on
\getenv owner_subject BFIT_OWNER_PILOT_SUBJECT
\getenv owner_email BFIT_OWNER_PILOT_EMAIL
\if :{?owner_subject}
\else
DO $ BEGIN RAISE EXCEPTION 'Owner pilot guard rejected operation'; END $;
\endif
\if :{?owner_email}
\else
DO $ BEGIN RAISE EXCEPTION 'Owner pilot guard rejected operation'; END $;
\endif
BEGIN;
SELECT singleton FROM bfit_account.customer_release_gate WHERE singleton FOR UPDATE;
WITH eligible AS (
 SELECT u.id FROM auth.users u WHERE u.id::text=:'owner_subject'
 AND lower(u.email)=lower(:'owner_email') AND u.role='authenticated'
 AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL AND u.is_anonymous IS FALSE
 AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp())
 AND u.email IS DISTINCT FROM 'bfit-qa-test@example.com'
 AND NOT EXISTS(SELECT 1 FROM bfit_account.qa_native_subject q WHERE q.subject=u.id)
 FOR SHARE OF u
), changed AS (
 UPDATE bfit_account.customer_release_gate g SET owner_pilot_subject=e.id
 FROM eligible e WHERE g.singleton AND g.enabled IS FALSE AND g.owner_pilot_enabled IS FALSE
 AND (g.owner_pilot_subject IS NULL OR g.owner_pilot_subject=e.id)
 RETURNING g.singleton
) SELECT count(*)=1 AS assignment_ok FROM changed
\gset
\if :assignment_ok
 SELECT count(*)=1 AS safe_readback FROM bfit_account.customer_release_gate
 WHERE singleton AND NOT enabled AND NOT owner_pilot_enabled AND owner_pilot_subject::text=:'owner_subject'
 \gset
 \if :safe_readback
 COMMIT;
 \echo BFIT_OWNER_SUBJECT_ASSIGNED; both admission switches remain disabled
 \else
 ROLLBACK;
 DO $ BEGIN RAISE EXCEPTION 'Owner pilot guard rejected operation'; END $;
 \endif
\else
 ROLLBACK;
 DO $ BEGIN RAISE EXCEPTION 'Owner pilot guard rejected operation'; END $;
\endif
