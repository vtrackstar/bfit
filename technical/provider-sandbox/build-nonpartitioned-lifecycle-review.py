"""Rollback-only lifecycle extension review for the non-partitioned trial.
Reuse the existing deletion authority, not a new public route or live grant.
No provider calls, login creation, credential provisioning or gate activation.
"""
from pathlib import Path
import hashlib,runpy,sys
ROOT=Path(__file__).resolve().parent
PINS={
  "customer-partition-purge-candidate.sql": "49d46ed5706b534efae185be324a0aca59233fb4",
  "customer-deletion-credential-fence-candidate.sql": "aeba2635e85dd39dc5db6dd8676c325bc142d2c6",
  "customer-credential-issuance-guard-candidate.sql": "554aeae45619bba4bad3ccccee3243a39ae2890c",
  "customer-reviewed-deletion-candidate.sql": "aced1aaece0b1e304132c5cb9a964586a5072148",
  "customer-reviewed-deletion-gateway-candidate.sql": "050d1cf0c9fbab35911ef8bac66f372d43ebc42a",
  "customer-reviewed-deletion-job-candidate.sql": "1d83978c7460d30521ed96c05a7fdcec222842f2",
  "customer-deletion-job-gateway-candidate.sql": "1345ff173164b7d5a3494dc60843a27960779d37",
  "customer-reviewed-deletion-worker-candidate.sql": "2f212453e539b685bf3552df7837600a4fd680d0"
}
TABLES=("restore_review","customer_journal","initial_receipt","anchor","event","head")
def build():
    parts=["""DO $pre$
DECLARE t text;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM bfit_account.customer_release_gate WHERE singleton AND NOT enabled AND NOT owner_pilot_enabled AND NOT restricted_trial_enabled FOR UPDATE) THEN RAISE EXCEPTION 'lifecycle gate not dormant'; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname LIKE 'bfit_partition_%' OR rolname LIKE 'bfit_deletion_%' OR rolname LIKE 'bfit_reviewed_deletion_%' OR rolname='bfit_credential_issuer_guard') OR to_regnamespace('bfit_deletion_job') IS NOT NULL THEN RAISE EXCEPTION 'lifecycle already installed or drifted'; END IF;
 IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='bfit_training_candidate' AND c.relname IN ('partition_entry_index','partition_manifest_page','partition_manifest','partition_page')) THEN RAISE EXCEPTION 'unexpected partition schema'; END IF;
 FOREACH t IN ARRAY ARRAY['bfit_account.identity','bfit_training_candidate.consent','bfit_training_candidate.restore_review','bfit_training_candidate.customer_journal','bfit_training_candidate.initial_receipt','bfit_training_candidate.anchor','bfit_training_candidate.event','bfit_training_candidate.head','bfit_customer_state.credential','bfit_customer_state.confirmation'] LOOP
 IF NOT EXISTS(SELECT 1 FROM pg_class WHERE oid=to_regclass(t) AND relrowsecurity AND relforcerowsecurity) THEN RAISE EXCEPTION 'lifecycle protected relation missing'; END IF;
 END LOOP;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='bfit_training_candidate.customer_journal'::regclass AND confrelid='bfit_training_candidate.head'::regclass AND contype='f' AND confdeltype='c') THEN RAISE EXCEPTION 'journal ownership constraint drift'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='bfit_training_candidate.restore_review'::regclass AND confrelid='bfit_training_candidate.head'::regclass AND contype='f' AND pg_get_constraintdef(oid)='FOREIGN KEY (account_id) REFERENCES bfit_training_candidate.head(account_id)') THEN RAISE EXCEPTION 'restore-review dependency drift'; END IF;
 IF EXISTS(SELECT 1 FROM pg_constraint WHERE contype='f' AND confrelid IN ('bfit_training_candidate.head'::regclass,'bfit_training_candidate.anchor'::regclass,'bfit_training_candidate.event'::regclass,'bfit_training_candidate.initial_receipt'::regclass,'bfit_training_candidate.customer_journal'::regclass,'bfit_training_candidate.restore_review'::regclass) AND conrelid NOT IN ('bfit_training_candidate.head'::regclass,'bfit_training_candidate.anchor'::regclass,'bfit_training_candidate.event'::regclass,'bfit_training_candidate.initial_receipt'::regclass,'bfit_training_candidate.customer_journal'::regclass,'bfit_training_candidate.restore_review'::regclass)) THEN RAISE EXCEPTION 'unreviewed inbound history dependency'; END IF;
END;
$pre$;"""]
    for name,pin in PINS.items():
        raw=(ROOT/name).read_bytes()
        assert hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()==pin,name
        s=raw.decode()
        if name=="customer-partition-purge-candidate.sql":
            old="'partition_entry_index','partition_manifest_page','partition_manifest','partition_page','initial_receipt','anchor','event','head'"
            assert s.count(old)==3
            s=s.replace(old,",".join("'"+t+"'" for t in TABLES))
        # These exact absent roles were excluded by preflight.
        for role in (",bfit_partition_write_gateway",",bfit_partition_migration_gateway"):
            s=s.replace(role,"")
        parts.append("-- pinned source "+name+" "+pin+"\n"+s)
    gate=runpy.run_path(str(ROOT/"build-restricted-trial-gate-review.py"))["build"]()
    start=gate.index("CREATE FUNCTION bfit_account.customer_trial_scope_matches")
    end=gate.index("REVOKE ALL ON FUNCTION bfit_account.customer_trial_scope_matches",start)
    fn=gate[start:end]
    old="AND session_user IN ('bfit_customer_control_login','bfit_customer_native_write_login','bfit_customer_history_login','bfit_customer_receipt_login')"
    assert fn.count(old)==1
    fn=fn.replace(old,"AND (session_user IN ('bfit_customer_control_login','bfit_customer_native_write_login','bfit_customer_history_login','bfit_customer_receipt_login') OR (session_user='bfit_restricted_deletion_login' AND EXISTS(SELECT 1 FROM bfit_account.identity d WHERE d.account_id=g.restricted_trial_account AND d.auth_subject=p_subject AND d.lifecycle='deletion-review')))")
    parts.append(fn.replace("CREATE FUNCTION","CREATE OR REPLACE FUNCTION",1))
    parts.append("""DO $post$
DECLARE r text; f record;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM bfit_account.customer_release_gate WHERE singleton AND NOT enabled AND NOT owner_pilot_enabled AND NOT restricted_trial_enabled) THEN RAISE EXCEPTION 'unexpected activation'; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('bfit_restricted_deletion_login','bfit_restricted_deletion_worker_login')) THEN RAISE EXCEPTION 'unexpected login'; END IF;
 FOR f IN SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='bfit_account' AND p.proname LIKE 'customer_%' LOOP
 FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role','authenticator'] LOOP
 IF has_function_privilege(r,f.oid,'EXECUTE') THEN RAISE EXCEPTION 'API execution escaped'; END IF;
 END LOOP;
 END LOOP;
END;
$post$;""")
    return "\n".join(parts)

# The real hosted postgres role is not a superuser. PostgreSQL 17 gives the
# creator ADMIN only; temporary SET/INHERIT and schema CREATE are required
# for owner transfer and the following ACL changes. Preserve ADMIN-only.
HOSTED_OWNERS={
    "bfit_partition_purger":"bfit_account",
    "bfit_credential_issuer_guard":"bfit_customer_state",
    "bfit_reviewed_deletion_executor":"bfit_account",
    "bfit_deletion_worker_executor":"bfit_account",
}
def build_hosted_operator():
    import re
    pre="""DO $operator$
DECLARE s text;
BEGIN
 IF current_user<>'postgres' OR session_user<>'postgres' OR current_setting('server_version_num')::int/10000<>17 OR current_setting('createrole_self_grant')<>'' THEN RAISE EXCEPTION 'operator context drift'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='postgres' AND rolcanlogin AND rolcreaterole AND rolbypassrls AND NOT rolsuper) OR NOT has_database_privilege('postgres',current_database(),'CREATE') THEN RAISE EXCEPTION 'operator privilege drift'; END IF;
 FOREACH s IN ARRAY ARRAY['bfit_account','bfit_training_candidate','bfit_customer_state'] LOOP
 IF NOT EXISTS(SELECT 1 FROM pg_namespace WHERE nspname=s AND nspowner='postgres'::regrole) THEN RAISE EXCEPTION 'schema owner drift'; END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM pg_class WHERE relnamespace IN ('bfit_account'::regnamespace,'bfit_training_candidate'::regnamespace,'bfit_customer_state'::regnamespace) AND relkind='r' AND relowner<>'postgres'::regrole) THEN RAISE EXCEPTION 'table owner drift'; END IF;
END;
$operator$;"""
    candidate=build()
    for role,schema in HOSTED_OWNERS.items():
        pattern=r"(?m)^CREATE ROLE "+role+r" [^;]+;"
        found=re.findall(pattern,candidate)
        assert len(found)==1,role
        candidate=candidate.replace(found[0],found[0]+"\nGRANT "+role+" TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET TRUE GRANTED BY postgres;\nGRANT CREATE ON SCHEMA "+schema+" TO "+role+";",1)
    parts=[pre,candidate]
    for role,schema in reversed(tuple(HOSTED_OWNERS.items())):
        parts.extend(("REVOKE CREATE ON SCHEMA "+schema+" FROM "+role+";","REVOKE "+role+" FROM postgres GRANTED BY postgres;"))
        parts.append("DO $owner$ BEGIN IF pg_has_role('postgres','"+role+"','SET') OR pg_has_role('postgres','"+role+"','USAGE') OR has_schema_privilege('"+role+"','"+schema+"','CREATE') THEN RAISE EXCEPTION 'temporary lifecycle owner privilege retained'; END IF; END; $owner$;")
    parts.append("""DO $roles$
BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE (rolname LIKE 'bfit_partition_%' OR rolname LIKE 'bfit_deletion_%' OR rolname LIKE 'bfit_reviewed_deletion_%' OR rolname='bfit_credential_issuer_guard') AND (rolcanlogin OR rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication OR rolinherit)) THEN RAISE EXCEPTION 'unsafe new lifecycle role'; END IF;
 IF EXISTS(SELECT 1 FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.roleid WHERE (r.rolname LIKE 'bfit_partition_%' OR r.rolname LIKE 'bfit_deletion_%' OR r.rolname LIKE 'bfit_reviewed_deletion_%' OR r.rolname='bfit_credential_issuer_guard') AND (m.member<>'postgres'::regrole OR NOT m.admin_option OR m.inherit_option OR m.set_option)) THEN RAISE EXCEPTION 'unexpected lifecycle membership'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_class WHERE oid='bfit_deletion_job.job'::regclass AND relrowsecurity AND relforcerowsecurity) THEN RAISE EXCEPTION 'job protection missing'; END IF;
END;
$roles$;""")
    return "BEGIN;\n"+"\n".join(parts)+"\nROLLBACK;\n"

if __name__=="__main__":sys.stdout.write("BEGIN;\n"+build()+"\nROLLBACK;\n")
