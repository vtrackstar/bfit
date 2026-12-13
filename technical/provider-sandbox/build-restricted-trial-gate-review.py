"""Rollback-only review of single disposable-account trial admission.

Preserve owner authentication-only and global admission behavior. This is not
an activation script. Exact live function/ownership metadata and a separately
authorized disposable identity must be confirmed before any hosted operation.
"""
from pathlib import Path
import sys
ROOT=Path(__file__).resolve().parent
def once(s,a,b):
    assert s.count(a)==1,a
    return s.replace(a,b)
def build():
    owner=(ROOT/"customer-owner-pilot-gate-review.sql").read_text()
    baseline=(ROOT/"customer-account-control-candidate.sql").read_text()
    session=owner[owner.index("CREATE OR REPLACE FUNCTION bfit_account.customer_session_subject()"):owner.index("-- This helper is internal")]
    control=owner[owner.index("CREATE OR REPLACE FUNCTION bfit_account.customer_consent_control("):owner.index("DO $postflight$")]
    enroll=baseline[baseline.index("CREATE FUNCTION bfit_account.customer_enroll("):baseline.index("ALTER FUNCTION bfit_account.customer_enroll(")]
    enroll=once(enroll,"CREATE FUNCTION","CREATE OR REPLACE FUNCTION")
    enroll=once(enroll,"sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;","sub:=bfit_account.customer_session_subject();IF sub IS NULL OR bfit_account.customer_trial_scope_matches(sub,NULL) THEN RETURN hold;END IF;")
    session=once(session,"IF admitted IS DISTINCT FROM true AND NOT (pilot_enabled IS TRUE AND pilot_subject IS NOT NULL AND sub IS NOT NULL AND sub=pilot_subject AND session_user='bfit_customer_control_login') THEN RETURN NULL; END IF;","IF admitted IS DISTINCT FROM true AND NOT (pilot_enabled IS TRUE AND pilot_subject IS NOT NULL AND sub IS NOT NULL AND sub=pilot_subject AND session_user='bfit_customer_control_login') AND NOT bfit_account.customer_trial_scope_matches(sub,NULL) THEN RETURN NULL; END IF;")
    session=once(session,"RETURN sub;","IF admitted IS DISTINCT FROM true AND NOT (pilot_enabled IS TRUE AND pilot_subject IS NOT NULL AND sub=pilot_subject AND session_user='bfit_customer_control_login') AND NOT bfit_account.customer_trial_scope_matches(sub,NULL) THEN RETURN NULL; END IF;\n    RETURN sub;")
    control=once(control,"IF p_operation NOT IN ('inspect','initialize') AND bfit_account.customer_public_release_enabled() IS DISTINCT FROM true THEN RETURN hold; END IF;","IF bfit_account.customer_trial_scope_matches(sub,NULL) THEN\n  IF NOT bfit_account.customer_trial_scope_matches(sub,p_account) OR p_operation NOT IN ('inspect','enable-sync','pause','resume','request-deletion') THEN RETURN hold; END IF;\n ELSIF p_operation NOT IN ('inspect','initialize') AND bfit_account.customer_public_release_enabled() IS DISTINCT FROM true THEN RETURN hold; END IF;")
    return """DO $pre$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM bfit_account.customer_release_gate WHERE singleton AND NOT enabled AND NOT owner_pilot_enabled FOR UPDATE) THEN RAISE EXCEPTION 'admission not dormant'; END IF;
 IF to_regprocedure('bfit_account.customer_trial_scope_matches(uuid,uuid)') IS NOT NULL THEN RAISE EXCEPTION 'trial schema drift'; END IF;
END;
$pre$;
ALTER TABLE bfit_account.customer_release_gate
 ADD COLUMN restricted_trial_enabled boolean NOT NULL DEFAULT false,
 ADD COLUMN restricted_trial_subject uuid REFERENCES auth.users(id),
 ADD COLUMN restricted_trial_account uuid REFERENCES bfit_account.identity(account_id),
 ADD COLUMN restricted_trial_expires timestamptz,
 ADD COLUMN restricted_trial_approval_digest text,
 ADD CONSTRAINT customer_gate_exclusive_restricted_trial CHECK (
  NOT restricted_trial_enabled OR (
   NOT enabled AND NOT owner_pilot_enabled AND restricted_trial_subject IS NOT NULL AND restricted_trial_account IS NOT NULL AND restricted_trial_subject<>restricted_trial_account AND restricted_trial_expires IS NOT NULL AND restricted_trial_approval_digest IS NOT NULL AND restricted_trial_approval_digest ~ '^[a-f0-9]{64}$'
  )
 );
-- Called only inside existing verified server authority; never an API grant.
-- Fail closed on missing/changed identity and expiry. No lookup of training rows.
CREATE FUNCTION bfit_account.customer_trial_scope_matches(p_subject uuid,p_account uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $trial$
 SELECT coalesce((
  SELECT NOT g.enabled AND NOT g.owner_pilot_enabled AND g.restricted_trial_enabled
   AND p_subject IS NOT NULL AND g.restricted_trial_subject=p_subject
   AND (p_account IS NULL OR p_account=g.restricted_trial_account)
   AND g.restricted_trial_approval_digest=nullif(current_setting('bfit.restricted_trial_approval',true),'')
   AND g.restricted_trial_expires>clock_timestamp()
   AND g.restricted_trial_expires<=clock_timestamp()+interval '24 hours'
   AND session_user IN ('bfit_customer_control_login','bfit_customer_native_write_login','bfit_customer_history_login','bfit_customer_receipt_login')
   AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=g.restricted_trial_account AND i.auth_subject=p_subject)
  FROM bfit_account.customer_release_gate g WHERE singleton
 ),false)
$trial$;
REVOKE ALL ON FUNCTION bfit_account.customer_trial_scope_matches(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role,authenticator;
GRANT EXECUTE ON FUNCTION bfit_account.customer_trial_scope_matches(uuid,uuid) TO bfit_training_controller,bfit_account_enroller;
"""+session+control+enroll+"""
DO $post$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM bfit_account.customer_release_gate WHERE singleton AND NOT enabled AND NOT owner_pilot_enabled AND NOT restricted_trial_enabled AND restricted_trial_subject IS NULL AND restricted_trial_account IS NULL) THEN RAISE EXCEPTION 'unexpected trial activation'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(ARRAY['anon','authenticated','service_role','authenticator','bfit_customer_control_gateway','bfit_customer_native_write_gateway','bfit_customer_history_gateway','bfit_customer_receipt_gateway']) r WHERE has_function_privilege(r,'bfit_account.customer_trial_scope_matches(uuid,uuid)','EXECUTE')) THEN RAISE EXCEPTION 'trial helper grant escaped'; END IF;
END;
$post$;
"""
if __name__=="__main__":
    sys.stdout.write("BEGIN;\n"+build()+"\nROLLBACK;\n")
