"""Restricted trial bootstrap rehearsal only.

No creation of provider users or public enrollment. Use only a separately
approved, newly created, confirmed disposable provider identity. The caller
must supply that identity privately; never substitute a real customer.
The helper below is transaction-local and may be used only with rollback
during qualification. It does not open any admission switch.
"""
SQL = """
DO $guard$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM bfit_account.customer_release_gate WHERE singleton AND NOT enabled AND NOT owner_pilot_enabled AND NOT restricted_trial_enabled AND owner_pilot_subject IS NULL AND restricted_trial_subject IS NULL AND restricted_trial_account IS NULL AND restricted_trial_expires IS NULL AND restricted_trial_approval_digest IS NULL FOR UPDATE) THEN
  RAISE EXCEPTION 'trial initialization held';
 END IF;
END;
$guard$;
CREATE FUNCTION pg_temp.bfit_initialize_empty_trial(p_subject uuid,p_email text,p_account uuid,p_expected_digest text)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $init$
BEGIN
 IF p_subject IS NULL OR p_account IS NULL OR p_subject=p_account OR p_email IS NULL OR length(p_email)>254 OR p_expected_digest IS NULL OR p_expected_digest !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'trial initialization held'; END IF;
 IF NOT EXISTS(SELECT 1 FROM bfit_account.customer_release_gate WHERE singleton AND NOT enabled AND NOT owner_pilot_enabled AND NOT restricted_trial_enabled AND owner_pilot_subject IS NULL AND restricted_trial_subject IS NULL AND restricted_trial_account IS NULL FOR UPDATE) THEN RAISE EXCEPTION 'trial initialization held'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('bfit-enrollment:'||p_subject::text,0));
 IF NOT EXISTS(SELECT 1 FROM auth.users u WHERE u.id=p_subject AND lower(u.email)=lower(p_email) AND u.role='authenticated' AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL AND u.is_anonymous IS FALSE AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp()) AND u.email IS DISTINCT FROM 'bfit-qa-test@example.com' AND NOT EXISTS(SELECT 1 FROM bfit_account.qa_native_subject q WHERE q.subject=u.id) FOR SHARE OF u) THEN RAISE EXCEPTION 'trial initialization held'; END IF;
 IF EXISTS(SELECT 1 FROM bfit_account.identity WHERE auth_subject=p_subject OR account_id=p_account) THEN RAISE EXCEPTION 'trial initialization held'; END IF;
 INSERT INTO bfit_account.identity(account_id,auth_subject) VALUES(p_account,p_subject);
 INSERT INTO bfit_training_candidate.consent(account_id,enabled,revision,epoch) VALUES(p_account,false,0,1);
 IF NOT EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id) WHERE i.account_id=p_account AND i.auth_subject=p_subject AND i.lifecycle='active' AND i.revision=1 AND NOT c.enabled AND c.revision=0 AND c.epoch=1) OR EXISTS(SELECT 1 FROM bfit_training_candidate.head WHERE account_id=p_account) OR EXISTS(SELECT 1 FROM bfit_training_candidate.customer_journal WHERE account_id=p_account) THEN RAISE EXCEPTION 'trial initialization held'; END IF;
 RETURN true;
END;
$init$;
REVOKE ALL ON FUNCTION pg_temp.bfit_initialize_empty_trial(uuid,text,uuid,text) FROM PUBLIC;
"""
def initialize(db,subject,email,account,approval_digest):
    # Qualification callers use a force-rollback transaction. No secrets,
    # provider JWTs, identities or training records appear in output.
    db.execute(SQL)
    return db.execute("SELECT pg_temp.bfit_initialize_empty_trial(%s::uuid,%s,%s::uuid,%s) AS result",(subject,email,account,approval_digest)).fetchone()["result"] is True
