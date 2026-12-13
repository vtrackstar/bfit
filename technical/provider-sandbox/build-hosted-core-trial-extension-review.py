"""Exact hosted baseline review wrapper, rollback only; never deploy.

The provider catalog was observed 2026-12-13. Reverify it immediately
before any separately approved operation. This wrapper never changes the
admission switches, assigns an identity, provisions a credential or commits.
"""
from pathlib import Path
import runpy,sys
ROOT=Path(__file__).resolve().parent
OWNERS=("bfit_account_enroller","bfit_training_controller","bfit_training_linker","bfit_training_writer","bfit_customer_history_reader","bfit_customer_receipt_reader")
PERSIST=OWNERS[:4]
FUNCTIONS={
 "customer_session_subject()":("postgres","839964c2df98510739b6b4e60190c176"),
 "customer_consent_control(uuid,text,bigint,bigint,bigint,boolean)":("bfit_training_controller","5a729ddc278c45d65365ae93b052fa2e"),
 "customer_enroll(boolean)":("bfit_account_enroller","ce0aa1d477e5a077138cc0e2ee4c4597"),
 "customer_public_release_enabled()":("postgres","dab50a43406427e05b45eed691418374"),
}
def quote(v):return "'"+v.replace("'","''")+"'"
def members_query():
    return """SELECT r.rolname AS role_name,g.rolname AS grantor,m.admin_option,m.inherit_option,m.set_option
    FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.roleid JOIN pg_roles g ON g.oid=m.grantor
    WHERE m.member='postgres'::regrole AND r.rolname IN ("""+",".join(map(quote,OWNERS))+")"
def expected_rows():
    return ",".join("("+",".join((quote(r),quote(g),a,i,s))+")"
      for r in OWNERS for g,a,i,s in ([("supabase_admin","true","false","false")]+([("postgres","false","true","false")] if r in PERSIST else [])))
def unchanged_members():
    q=members_query()
    return """IF EXISTS (WITH actual AS ("""+q+"""), expected(role_name,grantor,admin_option,inherit_option,set_option) AS (VALUES """+expected_rows()+""")
    (SELECT * FROM actual EXCEPT SELECT * FROM expected)
    UNION ALL (SELECT * FROM expected EXCEPT SELECT * FROM actual))
    THEN RAISE EXCEPTION 'hosted membership drift'; END IF;"""
def preflight():
    funcs=[]
    for sig,(owner,hash_value) in FUNCTIONS.items():
        funcs.append("IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure("+quote("bfit_account."+sig)+") AND pg_get_userbyid(proowner)="+quote(owner)+" AND md5(pg_get_functiondef(oid))="+quote(hash_value)+") THEN RAISE EXCEPTION 'hosted function drift'; END IF;")
    return """DO $pre$
DECLARE r text;
BEGIN
    IF current_user<>'postgres' OR session_user<>'postgres' OR current_setting('server_version_num')::int/10000<>17 THEN RAISE EXCEPTION 'unexpected hosted migration operator'; END IF;
    IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='postgres' AND rolbypassrls AND rolcreaterole AND rolcanlogin) THEN RAISE EXCEPTION 'operator attributes drift'; END IF;
    IF NOT EXISTS(SELECT 1 FROM bfit_account.customer_release_gate WHERE singleton AND NOT enabled AND NOT owner_pilot_enabled AND owner_pilot_subject IS NULL FOR UPDATE) THEN RAISE EXCEPTION 'hosted admission baseline changed'; END IF;
    FOREACH r IN ARRAY ARRAY["""+",".join(map(quote,OWNERS))+"""] LOOP
      IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=r AND NOT(rolcanlogin OR rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication OR rolinherit)) OR pg_has_role('postgres',r,'SET') OR has_schema_privilege(r,'bfit_account','CREATE') THEN RAISE EXCEPTION 'restricted owner attributes drift'; END IF;
    END LOOP;
"""+unchanged_members()+"\n"+"\n".join(funcs)+"\nEND;\n$pre$;"
def build():
    core=runpy.run_path(str(ROOT/"build-customer-dormant-core-extension.py"))
    trial=runpy.run_path(str(ROOT/"build-restricted-trial-gate-review.py"))
    parts=[preflight()]
    for r in OWNERS:
        parts.extend(("GRANT "+r+" TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET TRUE GRANTED BY postgres;",
          "GRANT CREATE ON SCHEMA bfit_account TO "+r+";"))
    parts.extend((core["build"](),trial["build"]()))
    for r in reversed(OWNERS):
        parts.append("REVOKE CREATE ON SCHEMA bfit_account FROM "+r+";")
        parts.append(("GRANT "+r+" TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET FALSE GRANTED BY postgres;") if r in PERSIST else ("REVOKE "+r+" FROM postgres GRANTED BY postgres;"))
    parts.append("""DO $post$
DECLARE r text;
BEGIN
    IF NOT EXISTS(SELECT 1 FROM bfit_account.customer_release_gate WHERE singleton AND NOT enabled AND NOT owner_pilot_enabled AND NOT restricted_trial_enabled AND restricted_trial_subject IS NULL AND restricted_trial_account IS NULL AND restricted_trial_approval_digest IS NULL AND restricted_trial_expires IS NULL) THEN RAISE EXCEPTION 'unexpected activation'; END IF;
    FOREACH r IN ARRAY ARRAY["""+",".join(map(quote,OWNERS))+"""] LOOP
      IF pg_has_role('postgres',r,'SET') OR has_schema_privilege(r,'bfit_account','CREATE') THEN RAISE EXCEPTION 'temporary privilege retained'; END IF;
    END LOOP;
"""+unchanged_members()+"""
    IF pg_get_userbyid((SELECT proowner FROM pg_proc WHERE oid='bfit_account.customer_session_subject()'::regprocedure))<>'postgres' OR pg_get_userbyid((SELECT proowner FROM pg_proc WHERE oid='bfit_account.customer_trial_scope_matches(uuid,uuid)'::regprocedure))<>'postgres' OR pg_get_userbyid((SELECT proowner FROM pg_proc WHERE oid='bfit_account.customer_consent_control(uuid,text,bigint,bigint,bigint,boolean)'::regprocedure))<>'bfit_training_controller' OR pg_get_userbyid((SELECT proowner FROM pg_proc WHERE oid='bfit_account.customer_enroll(boolean)'::regprocedure))<>'bfit_account_enroller' THEN RAISE EXCEPTION 'function owner changed'; END IF;
END;
$post$;""")
    return "BEGIN;\n"+"\n".join(parts)+"\nROLLBACK;\n"
if __name__=="__main__":sys.stdout.write(build())
