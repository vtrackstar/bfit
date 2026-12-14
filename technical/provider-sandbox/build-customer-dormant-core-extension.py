"""Core dormant schema extension review. NOT authorization to apply live.
Omit partition writes, public enrollment, gate activation, and erasure jobs.
The latter lifecycle operations require separate qualification before admission.
"""
from pathlib import Path
import hashlib,sys,json
ROOT=Path(__file__).resolve().parent
PINS={
    "customer-mixed-initial-link-candidate.sql": "a86b39ac8317446c305c2b088cbfbbcf1553fffa",
    "customer-mixed-initial-history-candidate.sql": "f7a623180e6f71f7426e700d62dd7f590485af6b",
    "customer-mixed-history-capacity-candidate.sql": "98e42435896b4e528f19001d214e4d6f7ce6bb47",
    "customer-mixed-diary-increment-candidate.sql": "b5366675d985ed8a44cae92503264abcc96ff459",
    "customer-mixed-family-addition-candidate.sql": "d295c21b26ff0da4e70c34fc3e11401e4b645d24",
    "customer-mixed-recurring-history-candidate.sql": "305c116fad2eed3c894a70291bff470b43415aa9",
    "customer-mixed-diary-receipt-candidate.sql": "92a095ad910705a5d9b62af25a3c65593916c08e",
    "customer-advanced-journal-candidate.sql": "9cf7f04ebfdb68e8fcb18c74b00131e954c4fe27"
}
GRANTS={
 "bfit_customer_native_write_gateway":(
 "customer_link_reviewed_mixed_initial(uuid,uuid,bigint,bigint,bigint,text,text,text,boolean,boolean)",
 "customer_append_reviewed_mixed_diary(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,boolean,boolean)",
 "customer_add_reviewed_mixed_family(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,boolean,boolean)",
 "customer_edit_reviewed_mixed_workout(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,boolean,boolean)",
 "customer_journal_append(uuid,jsonb,jsonb,boolean)"),
 "bfit_customer_history_gateway":(
 "customer_mixed_history_head(uuid)","customer_mixed_history_snapshot(uuid,bigint,text)",
 "customer_mixed_origin(uuid)","customer_mixed_review_base(uuid)",
 "customer_mixed_recurring_history_head(uuid)","customer_mixed_recurring_history_snapshot(uuid,bigint,text)",
 "customer_journal_read(uuid)","customer_journal_export_read(uuid,boolean,boolean)"),
 "bfit_customer_receipt_gateway":(
 "customer_initial_mixed_receipt(uuid,uuid,text,text)",
 "customer_mixed_diary_receipt(uuid,uuid,bigint,text,text,text)",
 "customer_mixed_family_receipt(uuid,uuid,bigint,text,text,text)",
 "customer_mixed_workout_receipt(uuid,uuid,bigint,text,text,text)")
}
OWNERS=("bfit_training_linker","bfit_training_writer","bfit_customer_history_reader","bfit_customer_receipt_reader")
PRE="""DO $pre$
DECLARE t text;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM bfit_account.customer_release_gate WHERE singleton AND NOT enabled AND NOT owner_pilot_enabled FOR UPDATE) THEN RAISE EXCEPTION 'both gates must be dormant'; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname LIKE 'bfit_partition_%') OR to_regclass('bfit_training_candidate.partition_manifest') IS NOT NULL OR to_regclass('bfit_training_candidate.customer_journal') IS NOT NULL OR to_regprocedure('bfit_account.customer_mixed_origin(uuid)') IS NOT NULL OR to_regprocedure('bfit_account.customer_link_reviewed_mixed_initial(uuid,uuid,bigint,bigint,bigint,text,text,text,boolean,boolean)') IS NOT NULL THEN RAISE EXCEPTION 'schema extension already present or drifted'; END IF;
 FOREACH t IN ARRAY ARRAY['bfit_account.identity','bfit_account.customer_release_gate','bfit_training_candidate.consent','bfit_training_candidate.head','bfit_training_candidate.anchor','bfit_training_candidate.event','bfit_training_candidate.initial_receipt'] LOOP
 IF NOT EXISTS(SELECT 1 FROM pg_class WHERE oid=to_regclass(t) AND relrowsecurity AND relforcerowsecurity) THEN RAISE EXCEPTION 'protected baseline drift'; END IF;
 END LOOP;
 IF (SELECT count(*) FROM pg_roles WHERE rolname IN ('bfit_training_linker','bfit_training_writer','bfit_customer_history_reader','bfit_customer_receipt_reader','bfit_customer_native_write_gateway','bfit_customer_history_gateway','bfit_customer_receipt_gateway') AND NOT (rolcanlogin OR rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolreplication OR rolinherit))<>7 THEN RAISE EXCEPTION 'restricted role drift'; END IF;
END;
$pre$;
"""
# Exact scoped consent policy used by existing qualified export context.
CONSENT="""GRANT SELECT(revision) ON bfit_account.identity TO bfit_customer_history_reader;
GRANT SELECT(account_id,epoch) ON bfit_training_candidate.consent TO bfit_customer_history_reader;
CREATE POLICY export_context_consent_read ON bfit_training_candidate.consent FOR SELECT TO bfit_customer_history_reader USING (account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=consent.account_id AND i.auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid) AND i.lifecycle IN ('active','paused')));
"""
def build():
    parts=[PRE,CONSENT]
    for name,pin in PINS.items():
        raw=(ROOT/name).read_bytes()
        assert hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()==pin,name
        content=raw.decode()
        if name=="customer-advanced-journal-candidate.sql":
            # These roles are absent in this intentionally non-partitioned
            # cohort. Preflight asserts absence; do not create dummy roles.
            marker=",bfit_partition_write_gateway,bfit_partition_migration_gateway;"
            assert content.count(marker)==1
            content=content.replace(marker,";")
        parts.append("-- pinned source "+name+" git blob "+pin+"\n"+content)
    for role,sigs in GRANTS.items():
        for sig in sigs:
            parts.append("GRANT EXECUTE ON FUNCTION bfit_account."+sig+" TO "+role+";")
    parts.append("""DO $post$
DECLARE f record;r text;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM bfit_account.customer_release_gate WHERE singleton AND NOT enabled AND NOT owner_pilot_enabled) THEN RAISE EXCEPTION 'gate changed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_class WHERE oid='bfit_training_candidate.customer_journal'::regclass AND relrowsecurity AND relforcerowsecurity) THEN RAISE EXCEPTION 'journal RLS missing'; END IF;
 FOR f IN SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='bfit_account' AND p.proname LIKE 'customer_%' LOOP
 FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role','authenticator'] LOOP
 IF has_function_privilege(r,f.oid,'EXECUTE') THEN RAISE EXCEPTION 'API function grant'; END IF;
 END LOOP;
 END LOOP;
END;
$post$;""")
    return "\n".join(parts)
if __name__=="__main__":
    # Never emit a runnable live migration; review SQL is explicitly rollback-only.
    sys.stdout.write("BEGIN;\n"+build()+"\nROLLBACK;\n")
