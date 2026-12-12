-- psql only; read-only, never activates either admission gate.
-- Supply BFIT_OWNER_PILOT_SUBJECT and BFIT_OWNER_PILOT_EMAIL privately from
-- independently confirmed owner configuration, not from a guessed database row.
-- No subject/email values in output or source control.
\set ON_ERROR_STOP on
\getenv owner_subject BFIT_OWNER_PILOT_SUBJECT
\getenv owner_email BFIT_OWNER_PILOT_EMAIL
\if :{?owner_subject}
\else
\echo Missing independently verified owner subject
DO $ BEGIN RAISE EXCEPTION 'Owner pilot guard rejected operation'; END $;
\endif
\if :{?owner_email}
\else
\echo Missing independently verified owner email
DO $ BEGIN RAISE EXCEPTION 'Owner pilot guard rejected operation'; END $;
\endif
BEGIN READ ONLY;
SELECT count(*)=1 AS owner_match
FROM auth.users u
WHERE u.id::text=:'owner_subject'
  AND lower(u.email)=lower(:'owner_email')
  AND u.role='authenticated'
  AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
  AND u.is_anonymous IS FALSE
  AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp())
  AND u.email IS DISTINCT FROM 'bfit-qa-test@example.com'
  AND NOT EXISTS(SELECT 1 FROM bfit_account.qa_native_subject q WHERE q.subject=u.id)
\gset
SELECT count(*)=1 AS gates_safe
FROM bfit_account.customer_release_gate
WHERE singleton AND enabled IS FALSE AND owner_pilot_enabled IS FALSE
  AND (owner_pilot_subject IS NULL OR owner_pilot_subject::text=:'owner_subject')
\gset
ROLLBACK;
\if :owner_match
  \if :gates_safe
    \echo BFIT_OWNER_IDENTITY_PREFLIGHT_PASS; no configuration changed
  \else
    \echo Owner gate state does not permit assignment
    DO $ BEGIN RAISE EXCEPTION 'Owner pilot guard rejected operation'; END $;
  \endif
\else
  \echo Owner identity mismatch or ineligible
  DO $ BEGIN RAISE EXCEPTION 'Owner pilot guard rejected operation'; END $;
\endif
