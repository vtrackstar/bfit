"""Disposable PG17 mixed initial link qualification; never a hosted migration.

Prepare a synthetic account using existing enrollment/control, then bind the
browser-generated review to that exact identity. Exercise the candidate with
the existing restricted writer role inside a rolled-back test transaction.
The opt-in connected step repeats preparation and commits fictional rows in
the ephemeral CI service for concurrent, restricted TLS readers only.
"""
import json,os,sys,hashlib
from pathlib import Path
from uuid import uuid4
import psycopg
from psycopg.types.json import Jsonb
from .store import connect

SUBJECT="77777777-7777-4777-8777-777777777777"
SESSION="88888888-8888-4888-8888-888888888888"
HOLD={"status":"review-required","releaseAdmission":False}
SIG="bfit_account.customer_link_reviewed_mixed_initial(uuid,uuid,bigint,bigint,bigint,text,text,text,boolean,boolean)"
RECEIPT="bfit_account.customer_initial_mixed_receipt(uuid,uuid,text,text)"
HEAD="bfit_account.customer_mixed_history_head(uuid)"
SNAP="bfit_account.customer_mixed_history_snapshot(uuid,bigint,text)"
INCREMENT="bfit_account.customer_append_reviewed_mixed_diary(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,boolean,boolean)"
WORKOUT="bfit_account.customer_edit_reviewed_mixed_workout(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,boolean,boolean)"
WORKOUT_RECEIPT="bfit_account.customer_mixed_workout_receipt(uuid,uuid,bigint,text,text,text)"
FAMILY="bfit_account.customer_add_reviewed_mixed_family(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,boolean,boolean)"
CAPACITY="bfit_account.customer_mixed_history_capacity(uuid,bigint,jsonb,jsonb,text)"
RECUR_HEAD="bfit_account.customer_mixed_recurring_history_head(uuid)"
RECUR_SNAP="bfit_account.customer_mixed_recurring_history_snapshot(uuid,bigint,text)"
FAMILY_RECEIPT="bfit_account.customer_mixed_family_receipt(uuid,uuid,bigint,text,text,text)"
RECUR_RECEIPT="bfit_account.customer_mixed_diary_receipt(uuid,uuid,bigint,text,text,text)"
ROOT=Path(__file__).resolve().parents[1]/"provider-sandbox"
def sha(s):return hashlib.sha256(s.encode()).hexdigest()
def raw(x):return json.dumps(x,ensure_ascii=False,separators=(",",":"),allow_nan=False)
def one(db,q,args=()):
    return db.execute(q,args).fetchone()["result"]
def claims(db):
    t=one(db,"SELECT floor(extract(epoch FROM clock_timestamp()))::bigint AS result")
    return dict(sub=SUBJECT,session_id=SESSION,iss="https://plymigufepnnlzgybpuh.supabase.co/auth/v1",aud="authenticated",role="authenticated",is_anonymous=False,iat=t-1,exp=t+240)
def set_claims(db,c):
    db.execute("SELECT set_config('request.jwt.claims',%s,true)",(raw(c),))
def guard():
    assert os.environ.get("CI")=="true" and os.environ.get("BFIT_CUSTOMER_SUBSET_SQL")=="1"
    assert os.environ.get("BFIT_SYNTHETIC_DSN")=="postgresql://bfit_fixture:local_fixture_only@127.0.0.1:5432/bfit_synthetic"
def prepare(db):
    with db.transaction():
        assert one(db,"SELECT NOT enabled AS result FROM bfit_account.customer_release_gate WHERE singleton")
        db.execute("INSERT INTO auth.users VALUES (%s,'mixed-transaction-fixture@example.invalid','authenticated',now(),false,NULL,NULL)",(SUBJECT,))
        db.execute("INSERT INTO auth.sessions VALUES (%s,%s,NULL)",(SESSION,SUBJECT))
        db.execute("UPDATE bfit_account.customer_release_gate SET enabled=true")
        set_claims(db,claims(db))
        a=one(db,"SELECT bfit_account.customer_enroll(true) AS result")
        assert a["status"]=="account-ready"
        account=a["accountId"];c=a["consent"]
        assert account!=SUBJECT
        enabled=one(db,"SELECT bfit_account.customer_consent_control(%s::uuid,'enable-sync',%s,%s,%s,true) AS result",(account,c["identityRevision"],c["consentRevision"],c["epoch"]))
        assert enabled["enabled"] is True
        assert one(db,"SELECT count(*)=0 AS result FROM bfit_training_candidate.head WHERE account_id=%s",(account,))
        db.execute("UPDATE bfit_account.customer_release_gate SET enabled=false")
        return dict(subject=SUBJECT,account=account,controlRevision=enabled["identityRevision"],consentGeneration=enabled["consentRevision"],sessionEpoch=enabled["epoch"])
def check(db,*,stage=False):
    p=json.loads((Path(os.environ["RUNNER_TEMP"])/"bfit-mixed-link-fixture.json").read_text())
    assert p["subject"]==SUBJECT
    account=p["account"]
    rows=json.loads(p["raw"])
    food=[r for r in rows if r[0].startswith("bfit-nutrition-v1:")]
    native=[r for r in rows if not r[0].startswith("bfit-nutrition-v1:")]
    assert len(food)==1 and food[0][0]=="bfit-nutrition-v1:"+SUBJECT
    assert sha(raw(food[0]))==p["nutritionDigest"] and sha(raw(native))==p["workoutDigest"]
    assert sha(p["raw"])==p["digest"]
    class Rollback(Exception):pass
    try:
        with db.transaction():
            assert one(db,"SELECT NOT enabled AS result FROM bfit_account.customer_release_gate WHERE singleton")
            db.execute((ROOT/"customer-mixed-initial-link-candidate.sql").read_text())
            db.execute((ROOT/"customer-mixed-initial-history-candidate.sql").read_text())
            db.execute((ROOT/"customer-mixed-history-capacity-candidate.sql").read_text())
            db.execute((ROOT/"customer-mixed-diary-increment-candidate.sql").read_text())
            db.execute((ROOT/"customer-mixed-family-addition-candidate.sql").read_text())
            db.execute((ROOT/"customer-compact-diary-increment-candidate.sql").read_text())
            db.execute((ROOT/"customer-compact-history-tail-candidate.sql").read_text())
            db.execute((ROOT/"customer-compact-event-page-candidate.sql").read_text())
            db.execute((ROOT/"customer-compact-diary-receipt-candidate.sql").read_text())
            db.execute((ROOT/"customer-partition-shadow-candidate.sql").read_text())
            db.execute((ROOT/"customer-partition-shadow-reader-candidate.sql").read_text())
            db.execute((ROOT/"customer-partition-initial-cutover-candidate.sql").read_text())
            db.execute((ROOT/"customer-partition-initial-root-reader-candidate.sql").read_text())
            db.execute((ROOT/"customer-partition-mutation-candidate.sql").read_text())
            db.execute((ROOT/"customer-partition-workout-add-candidate.sql").read_text())
            workout_sig="bfit_account.customer_add_partition_workout(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,boolean,boolean)"
            for role in ("anon","authenticated","service_role","authenticator","bfit_customer_native_write_gateway","bfit_customer_history_gateway","bfit_customer_receipt_gateway","bfit_partition_migration_gateway","bfit_partition_write_gateway"):
                assert not one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",(role,workout_sig))
            db.execute("GRANT EXECUTE ON FUNCTION "+workout_sig+" TO bfit_partition_write_gateway")
            db.execute((ROOT/"customer-partition-workout-update-candidate.sql").read_text())
            update_sig=workout_sig.replace("customer_add_partition_workout","customer_update_partition_workout")
            for role in ("anon","authenticated","service_role","authenticator","bfit_customer_native_write_gateway","bfit_customer_history_gateway","bfit_customer_receipt_gateway","bfit_partition_migration_gateway","bfit_partition_write_gateway"):
                assert not one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",(role,update_sig))
            db.execute("GRANT EXECUTE ON FUNCTION "+update_sig+" TO bfit_partition_write_gateway")
            db.execute((ROOT/"customer-partition-metadata-candidate.sql").read_text())
            metadata_sig="bfit_account.customer_update_partition_metadata(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,text,boolean,boolean)"
            for role in ("anon","authenticated","service_role","authenticator","bfit_customer_native_write_gateway","bfit_customer_history_gateway","bfit_customer_receipt_gateway","bfit_partition_migration_gateway","bfit_partition_write_gateway"):
                assert not one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",(role,metadata_sig))
            db.execute("GRANT EXECUTE ON FUNCTION "+metadata_sig+" TO bfit_partition_write_gateway")



            db.execute((ROOT/"customer-partition-current-reader-candidate.sql").read_text())
            db.execute((ROOT/"customer-partition-event-page-candidate.sql").read_text())
            partition_history_sig="bfit_account.customer_partition_event_page(uuid,bigint,text,bigint,integer)"
            for role in ("anon","authenticated","service_role","authenticator","bfit_customer_native_write_gateway","bfit_customer_history_gateway","bfit_customer_receipt_gateway","bfit_partition_migration_gateway","bfit_partition_write_gateway"):
                assert not one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",(role,partition_history_sig))
            db.execute("GRANT EXECUTE ON FUNCTION "+partition_history_sig+" TO bfit_customer_history_gateway")

            current_read_sig="bfit_account.customer_partition_current_read(uuid,bigint,text,text,integer)"
            for role in ("anon","authenticated","service_role","authenticator","bfit_customer_native_write_gateway","bfit_customer_history_gateway","bfit_customer_receipt_gateway","bfit_partition_migration_gateway","bfit_partition_write_gateway"):
                assert not one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",(role,current_read_sig))
            db.execute("GRANT EXECUTE ON FUNCTION "+current_read_sig+" TO bfit_customer_history_gateway")
            db.execute((ROOT/"customer-partition-export-context-candidate.sql").read_text())
            export_context_sig="bfit_account.customer_partition_export_context(uuid)"
            for role in ("anon","authenticated","service_role","authenticator","bfit_customer_native_write_gateway","bfit_customer_history_gateway","bfit_customer_receipt_gateway","bfit_partition_migration_gateway","bfit_partition_write_gateway"):
                assert not one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",(role,export_context_sig))
            db.execute("GRANT EXECUTE ON FUNCTION "+export_context_sig+" TO bfit_customer_history_gateway")


            mutation_sig="bfit_account.customer_mutate_partition_diary(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,jsonb,text,text,text,boolean,boolean)"
            for role in ("anon","authenticated","service_role","authenticator","bfit_customer_native_write_gateway","bfit_customer_history_gateway","bfit_customer_receipt_gateway","bfit_partition_migration_gateway","bfit_partition_write_gateway"):
                assert not one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",(role,mutation_sig))
            assert not one(db,"SELECT has_column_privilege('bfit_partition_writer','bfit_training_candidate.head','generation','UPDATE') AS result")
            assert not one(db,"SELECT has_table_privilege('bfit_partition_write_gateway','bfit_training_candidate.partition_page','SELECT,INSERT,UPDATE,DELETE') AS result")
            db.execute("GRANT USAGE ON SCHEMA bfit_account TO bfit_partition_write_gateway")
            db.execute("GRANT EXECUTE ON FUNCTION "+mutation_sig+" TO bfit_partition_write_gateway")

            cutover_read_sig="bfit_account.customer_initial_partition_root_read(uuid,text,text,integer)"
            for role in ("anon","authenticated","service_role","authenticator","bfit_customer_native_write_gateway","bfit_customer_history_gateway","bfit_customer_receipt_gateway","bfit_partition_migration_gateway"):
                assert not one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",(role,cutover_read_sig))
            db.execute("GRANT EXECUTE ON FUNCTION "+cutover_read_sig+" TO bfit_customer_history_gateway")

            cutover_sig="bfit_account.customer_cutover_initial_partition(uuid,uuid,bigint,bigint,bigint,text,text,text,text,text,text,text,boolean,boolean,boolean)"
            for role in ("anon","authenticated","service_role","authenticator","bfit_customer_native_write_gateway","bfit_customer_history_gateway","bfit_customer_receipt_gateway","bfit_partition_migration_gateway"):
                assert not one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",(role,cutover_sig))
            assert not one(db,"SELECT has_table_privilege('bfit_partition_migration_gateway','bfit_training_candidate.head','SELECT,INSERT,UPDATE,DELETE') AS result")
            assert not one(db,"SELECT has_column_privilege('bfit_training_writer','bfit_training_candidate.head','generation','UPDATE') AS result")
            db.execute("GRANT USAGE ON SCHEMA bfit_account TO bfit_partition_migration_gateway")
            db.execute("GRANT EXECUTE ON FUNCTION "+cutover_sig+" TO bfit_partition_migration_gateway")

            shadow_sig="bfit_account.customer_publish_partition_shadow(uuid,bigint,bigint,bigint,bigint,text,text,text,text,jsonb,boolean,boolean)"
            shadow_read_sig="bfit_account.customer_partition_shadow_read(uuid,bigint,text,text,integer)"
            shadow_entry_sig="bfit_account.customer_partition_shadow_entry(uuid,bigint,text,text,text)"
            for role in ("anon","authenticated","service_role","authenticator","bfit_customer_native_write_gateway","bfit_customer_receipt_gateway","bfit_customer_history_gateway"):
                for name in (shadow_sig,shadow_read_sig,shadow_entry_sig):
                    assert not one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",(role,name))
                for table in ("partition_page","partition_manifest","partition_manifest_page","partition_entry_index"):
                    assert not one(db,"SELECT has_table_privilege(%s,%s,'SELECT,INSERT,UPDATE,DELETE') AS result",(role,"bfit_training_candidate."+table))
            db.execute("GRANT EXECUTE ON FUNCTION "+shadow_sig+" TO bfit_customer_native_write_gateway")
            db.execute("GRANT EXECUTE ON FUNCTION "+shadow_read_sig+" TO bfit_customer_history_gateway")
            db.execute("GRANT EXECUTE ON FUNCTION "+shadow_entry_sig+" TO bfit_customer_history_gateway")

            compact_receipt_sig="bfit_account.customer_compact_diary_receipt(uuid,uuid,bigint,text,text,text)"
            compact_page_sig="bfit_account.customer_compact_event_page(uuid,bigint,text,bigint,integer)"
            compact_sig="bfit_account.customer_append_reviewed_compact_diary(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,text,boolean,boolean)"
            compact_tail_sig="bfit_account.customer_compact_history_tail(uuid,bigint,text)"
            for role in ("anon","authenticated","service_role","authenticator","bfit_customer_native_write_gateway","bfit_customer_receipt_gateway","bfit_customer_history_gateway"):
                for name in (compact_sig,compact_tail_sig,compact_page_sig,compact_receipt_sig):
                    assert not one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",(role,name))
            db.execute("GRANT EXECUTE ON FUNCTION "+compact_sig+" TO bfit_customer_native_write_gateway")
            db.execute("GRANT EXECUTE ON FUNCTION "+compact_tail_sig+" TO bfit_customer_history_gateway")
            db.execute("GRANT EXECUTE ON FUNCTION "+compact_page_sig+" TO bfit_customer_history_gateway")
            db.execute("GRANT EXECUTE ON FUNCTION "+compact_receipt_sig+" TO bfit_customer_receipt_gateway")

            for role in ("anon","authenticated","service_role","authenticator","bfit_customer_native_write_gateway","bfit_customer_receipt_gateway","bfit_customer_history_gateway"):
                for name in (FAMILY,WORKOUT,CAPACITY):
                    assert not one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",(role,name))
            for name in (FAMILY,WORKOUT):
                db.execute("GRANT EXECUTE ON FUNCTION "+name+" TO bfit_customer_native_write_gateway")
            db.execute((ROOT/"customer-mixed-recurring-history-candidate.sql").read_text())
            db.execute((ROOT/"customer-mixed-diary-receipt-candidate.sql").read_text())
            origin_sig="bfit_account.customer_mixed_origin(uuid)"
            for role in ("anon","authenticated","service_role","authenticator","bfit_customer_history_gateway","bfit_customer_native_write_gateway","bfit_customer_receipt_gateway"):
                assert not one(db,"SELECT has_function_privilege(%s,%s,\'EXECUTE\') AS result",(role,origin_sig))
            db.execute("GRANT EXECUTE ON FUNCTION "+origin_sig+" TO bfit_customer_history_gateway")
            base_sig="bfit_account.customer_mixed_review_base(uuid)"
            for role in ("anon","authenticated","service_role","authenticator","bfit_customer_history_gateway","bfit_customer_native_write_gateway","bfit_customer_receipt_gateway"):
                assert not one(db,"SELECT has_function_privilege(%s,%s,\'EXECUTE\') AS result",(role,base_sig))
            db.execute("GRANT EXECUTE ON FUNCTION "+base_sig+" TO bfit_customer_history_gateway")
            for name,role in ((RECUR_HEAD,"bfit_customer_history_gateway"),(RECUR_SNAP,"bfit_customer_history_gateway"),(RECUR_RECEIPT,"bfit_customer_receipt_gateway"),(FAMILY_RECEIPT,"bfit_customer_receipt_gateway"),(WORKOUT_RECEIPT,"bfit_customer_receipt_gateway")):
                for tested in ("anon","authenticated","service_role","authenticator","bfit_customer_native_write_gateway","bfit_customer_receipt_gateway","bfit_customer_history_gateway"):
                    assert not one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",(tested,name))
                db.execute("GRANT EXECUTE ON FUNCTION "+name+" TO "+role)

            for role in ("anon","authenticated","service_role","authenticator","bfit_customer_native_write_gateway","bfit_customer_receipt_gateway","bfit_customer_history_gateway"):
                assert not one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",(role,INCREMENT))
            db.execute("GRANT EXECUTE ON FUNCTION "+INCREMENT+" TO bfit_customer_native_write_gateway")
            for name in (HEAD,SNAP):
                for role in ("anon","authenticated","service_role","authenticator","bfit_customer_native_write_gateway","bfit_customer_receipt_gateway","bfit_customer_history_gateway"):
                    assert not one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",(role,name))
                db.execute("GRANT EXECUTE ON FUNCTION "+name+" TO bfit_customer_history_gateway")
            for role in ("anon","authenticated","service_role","authenticator","bfit_customer_native_write_gateway"):
                assert not one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",(role,SIG))
            for role in ("anon","authenticated","service_role","authenticator","bfit_customer_native_write_gateway","bfit_customer_receipt_gateway"):
                assert not one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",(role,RECEIPT))
            # Test-only grant; rolled back with all writes and DDL.
            db.execute("GRANT EXECUTE ON FUNCTION "+SIG+" TO bfit_customer_native_write_gateway")
            db.execute("GRANT EXECUTE ON FUNCTION "+RECEIPT+" TO bfit_customer_receipt_gateway")
            set_claims(db,claims(db))
            args=(account,str(uuid4()),p["controlRevision"],p["consentGeneration"],p["sessionEpoch"],p["sourceDigest"],p["raw"],p["digest"],True,True)
            statement="SELECT bfit_account.customer_link_reviewed_mixed_initial(%s::uuid,%s::uuid,%s,%s,%s,%s,%s,%s,%s,%s) AS result"
            def call(a=args):
                db.execute("SET LOCAL ROLE bfit_customer_native_write_gateway")
                try:return one(db,statement,a)
                finally:db.execute("RESET ROLE")
            def empty():
                assert one(db,"SELECT count(*)=0 AS result FROM bfit_training_candidate.head WHERE account_id=%s",(account,))
                assert one(db,"SELECT count(*)=0 AS result FROM bfit_training_candidate.anchor WHERE account_id=%s",(account,))
                assert one(db,"SELECT count(*)=0 AS result FROM bfit_training_candidate.initial_receipt WHERE account_id=%s",(account,))
            def receipt(a=None):
                db.execute("SET LOCAL ROLE bfit_customer_receipt_gateway")
                try:return one(db,"SELECT bfit_account.customer_initial_mixed_receipt(%s::uuid,%s::uuid,%s,%s) AS result",a or (account,args[1],p["sourceDigest"],p["digest"]))
                finally:db.execute("RESET ROLE")
            def history(which="head",a=None):
                db.execute("SET LOCAL ROLE bfit_customer_history_gateway")
                try:
                    if which=="head":return one(db,"SELECT bfit_account.customer_mixed_history_head(%s::uuid) AS result",a or (account,))
                    return one(db,"SELECT bfit_account.customer_mixed_history_snapshot(%s::uuid,%s,%s) AS result",a or (account,1,p["digest"]))
                finally:db.execute("RESET ROLE")
            if stage=="rival":
                db.execute((ROOT/"customer-advanced-journal-candidate.sql").read_text())
                db.execute("GRANT EXECUTE ON FUNCTION bfit_account.customer_journal_read(uuid) TO bfit_customer_history_gateway")
                export_sig="bfit_account.customer_journal_export_read(uuid,boolean,boolean)"
                for role in ("anon","authenticated","service_role","authenticator","bfit_customer_native_write_gateway","bfit_customer_history_gateway","bfit_customer_receipt_gateway","bfit_partition_write_gateway","bfit_partition_migration_gateway"):
                    assert not one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",(role,export_sig))
                assert not one(db,"SELECT has_table_privilege('bfit_customer_history_gateway','bfit_training_candidate.customer_journal','SELECT,INSERT,UPDATE,DELETE') AS result")
                assert not one(db,"SELECT has_table_privilege('bfit_customer_history_reader','bfit_training_candidate.customer_journal','INSERT,UPDATE,DELETE') AS result")
                db.execute("GRANT EXECUTE ON FUNCTION "+export_sig+" TO bfit_customer_history_gateway")
                db.execute("GRANT EXECUTE ON FUNCTION bfit_account.customer_journal_append(uuid,jsonb,jsonb,boolean) TO bfit_customer_native_write_gateway")
            def review_base(requested=account):
                db.execute("SET LOCAL ROLE bfit_customer_history_gateway")
                try:return one(db,"SELECT bfit_account.customer_mixed_review_base(%s::uuid) AS result",(requested,))
                finally:db.execute("RESET ROLE")
            assert review_base()==HOLD
            assert history()==HOLD and history("snapshot")==HOLD
            assert receipt()==HOLD
            assert call()==HOLD;empty()
            db.execute("UPDATE bfit_account.customer_release_gate SET enabled=true")
            observed=review_base()
            assert observed["status"]=="mixed-review-empty" and observed["state"]["account"]==account and observed["state"]["subject"]==SUBJECT
            assert review_base(str(uuid4()))==HOLD
            assert call(args[:-2]+(False,True))==HOLD
            assert call(args[:-2]+(True,False))==HOLD
            assert call(args[:2]+(args[2]+1,)+args[3:])==HOLD
            assert call(args[:7]+("0"*64,True,True))==HOLD
            for changed in [native,rows+[food[0]],[[r[0],r[1]] if r[0]!=food[0][0] else ["bfit-nutrition-v1:foreign",r[1]] for r in rows]]:
                bad=raw(changed)
                assert call(args[:6]+(bad,sha(bad),True,True))==HOLD
            empty();assert receipt()==HOLD
            # Force the third insert to fail; neither lane nor receipt may remain.
            db.execute("""CREATE FUNCTION pg_temp.bfit_mixed_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fictional receipt fault'; END; $$""")
            db.execute("CREATE TRIGGER bfit_mixed_fault BEFORE INSERT ON bfit_training_candidate.initial_receipt FOR EACH ROW EXECUTE FUNCTION pg_temp.bfit_mixed_fault()")
            try:
                with db.transaction():
                    # Reset role automatically by savepoint rollback on fault.
                    db.execute("SET LOCAL ROLE bfit_customer_native_write_gateway")
                    one(db,statement,args)
            except psycopg.errors.RaiseException:pass
            else:raise AssertionError("receipt fault unexpectedly committed")
            empty();assert receipt()==HOLD
            db.execute("DROP TRIGGER bfit_mixed_fault ON bfit_training_candidate.initial_receipt")
            if stage=="rival":
                db.execute("SAVEPOINT before_reviewed_link")
            assert call()=={"status":"committed","revision":1,"digest":p["digest"],"releaseAdmission":False}
            assert call()["status"]=="replay-noop"
            assert receipt()=={"status":"receipt-verified","revision":1,"digest":p["digest"],"releaseAdmission":False}
            for bad in [(str(uuid4()),args[1],p["sourceDigest"],p["digest"]),(account,str(uuid4()),p["sourceDigest"],p["digest"]),(account,args[1],"0"*64,p["digest"]),(account,args[1],p["sourceDigest"],"0"*64)]:
                assert receipt(bad)==HOLD
            assert call((args[0],str(uuid4()),*args[2:]))==HOLD
            body=one(db,"SELECT body AS result FROM bfit_training_candidate.anchor WHERE account_id=%s AND revision=1",(account,))
            assert body=={"domain":"customer-mixed-initial-v1","revision":1,"digest":p["digest"],"sourceDigest":p["sourceDigest"],"rows":rows}
            assert one(db,"SELECT digest AS result FROM bfit_training_candidate.head WHERE account_id=%s",(account,))==p["digest"]
            assert one(db,"SELECT digest AS result FROM bfit_training_candidate.initial_receipt WHERE account_id=%s",(account,))==p["digest"]
            assert history()=={"status":"head-verified","revision":1,"generation":0,"digest":p["digest"],"releaseAdmission":False}
            packet=history("snapshot")
            assert packet["status"]=="snapshot-ready"
            assert history("snapshot",(account,2,p["digest"]))==HOLD
            assert history("snapshot",(account,1,"0"*64))==HOLD
            assert history("head",(str(uuid4()),))==HOLD
            assert history("snapshot",(str(uuid4()),1,p["digest"]))==HOLD
            import subprocess
            result=subprocess.run(["node",str(ROOT/"check-customer-mixed-history.fixture.mjs")],input=raw(dict(subject=SUBJECT,packet=packet,trustedDigest=p["digest"],trustedSourceDigest=p["sourceDigest"],trustedRequest=args[1])),text=True,capture_output=True,timeout=15)
            assert result.returncode==0,"independent mixed history review failed"
            assert "BFIT_CURRENT_MIXED_HISTORY_INTEGRITY_PASS;" in result.stdout
            print(result.stdout.strip())
            observed=review_base()
            assert observed["status"]=="mixed-review-head" and observed["head"]=={"revision":1,"generation":0,"digest":p["digest"]}
            print("BFIT_MIXED_REVIEW_BASE_SQL_PASS; explicit own empty and populated observations, disabled and foreign denial")
            # Existing workout-only read and receipt lanes cannot reinterpret mixed history.
            assert one(db,"SELECT bfit_account.customer_history_head(%s::uuid) AS result",(account,))==HOLD
            assert one(db,"SELECT bfit_account.customer_initial_native_receipt(%s::uuid,%s::uuid,%s) AS result",(account,args[1],p["digest"]))==HOLD
            # A real second diary entry replayed in the sealed browser module.
            nxt=p["increment"]
            assert sha(nxt["raw"])==nxt["digest"]
            nr=json.loads(nxt["raw"])
            assert [r for r in nr if r[0]!=food[0][0]]==native
            inc=(account,str(uuid4()),p["controlRevision"],p["consentGeneration"],p["sessionEpoch"],1,p["digest"],p["raw"],nxt["raw"],nxt["sourceDigest"],nxt["digest"],True,True)
            stmt="SELECT bfit_account.customer_append_reviewed_mixed_diary(%s::uuid,%s::uuid,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) AS result"
            def append(a=inc):
                db.execute("SET LOCAL ROLE bfit_customer_native_write_gateway")
                try:return one(db,stmt,a)
                finally:db.execute("RESET ROLE")
            def recurring_read(name,a=None):
                role="bfit_customer_receipt_gateway" if name=="receipt" else "bfit_customer_history_gateway"
                db.execute("SET LOCAL ROLE "+role)
                try:
                    if name=="receipt":return one(db,"SELECT bfit_account.customer_mixed_diary_receipt(%s::uuid,%s::uuid,%s,%s,%s,%s) AS result",a or (account,inc[1],1,p["digest"],nxt["digest"],nxt["sourceDigest"]))
                    if name=="head":return one(db,"SELECT bfit_account.customer_mixed_recurring_history_head(%s::uuid) AS result",a or (account,))
                    return one(db,"SELECT bfit_account.customer_mixed_recurring_history_snapshot(%s::uuid,%s,%s) AS result",a or (account,2,nxt["digest"]))
                finally:db.execute("RESET ROLE")
            for name in ("receipt","head","snapshot"):assert recurring_read(name)==HOLD
            # Both candidates derive from distinct actual browser diary entries,
            # independently replayed against this same fictional account base.
            # Test each ordering under rollback; this is sequential stale-head
            # qualification, not two authenticated concurrent cloud writers.
            peer=p["peerDiary"]
            assert sha(peer["raw"])==peer["digest"] and peer["digest"]!=nxt["digest"]
            assert [r for r in json.loads(peer["raw"]) if r[0]!=food[0][0]]==native
            rival=(account,str(uuid4()),p["controlRevision"],p["consentGeneration"],p["sessionEpoch"],1,p["digest"],p["raw"],peer["raw"],peer["sourceDigest"],peer["digest"],True,True)
            class RivalRollback(Exception):pass
            for winner,loser,expected in [(inc,rival,nxt),(rival,inc,peer)]:
                try:
                    with db.transaction():
                        assert append(winner)=={"status":"committed","revision":2,"digest":expected["digest"],"releaseAdmission":False}
                        assert append(loser)==HOLD
                        assert append(winner)["status"]=="replay-noop"
                        assert recurring_read("receipt",(account,winner[1],1,p["digest"],winner[10],winner[9]))=={"status":"receipt-verified","revision":2,"digest":expected["digest"],"releaseAdmission":False}
                        assert recurring_read("receipt",(account,loser[1],1,p["digest"],loser[10],loser[9]))==HOLD
                        assert recurring_read("head")=={"status":"head-verified","revision":2,"generation":0,"digest":expected["digest"],"releaseAdmission":False}
                        packet=recurring_read("snapshot",(account,2,expected["digest"]))
                        reviewed=subprocess.run(["node",str(ROOT/"check-customer-mixed-history.fixture.mjs")],input=raw(dict(subject=SUBJECT,packet=packet,trustedRevision=2,trustedDigest=expected["digest"],trustedInitialDigest=p["digest"],trustedSourceDigest=p["sourceDigest"],trustedRequest=args[1])),text=True,capture_output=True,timeout=15)
                        assert reviewed.returncode==0 and "BFIT_CURRENT_MIXED_RECURRING_HISTORY_PASS;" in reviewed.stdout
                        assert one(db,"SELECT count(*)=1 AS result FROM bfit_training_candidate.event WHERE account_id=%s",(account,))
                        raise RivalRollback()
                except RivalRollback:pass
                assert one(db,"SELECT count(*)=0 AS result FROM bfit_training_candidate.event WHERE account_id=%s",(account,))
                assert history()=={"status":"head-verified","revision":1,"generation":0,"digest":p["digest"],"releaseAdmission":False}
            print("BFIT_INDEPENDENT_DIARY_SQL_CONFLICT_PASS; two native browser entries; both sequential winner orderings; stale receipt denied; exact history; rollback only")
            if stage=="rival":
                # Keep the prior rollback assertions. Only the subsequent
                # authenticated browser link may establish the race baseline.
                db.execute("ROLLBACK TO SAVEPOINT before_reviewed_link")
                db.execute("RELEASE SAVEPOINT before_reviewed_link")
                empty()
                return p,args[1],inc,rival
            # Exercise compact format in its own savepoint; retain previous
            # qualified v1 scenario unchanged after rollback.
            class CompactRollback(Exception):pass
            try:
                with db.transaction():
                    delta=p["compactDelta"]
                    compact_args=inc[:11]+(delta["entryRaw"],True,True)
                    compact_stmt="SELECT bfit_account.customer_append_reviewed_compact_diary(%s::uuid,%s::uuid,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) AS result"
                    def compact_write(a=compact_args):
                        db.execute("SET LOCAL ROLE bfit_customer_native_write_gateway")
                        try:return one(db,compact_stmt,a)
                        finally:db.execute("RESET ROLE")
                    def compact_read(revision=2,digest=nxt["digest"]):
                        db.execute("SET LOCAL ROLE bfit_customer_history_gateway")
                        try:return one(db,"SELECT bfit_account.customer_compact_history_tail(%s::uuid,%s,%s) AS result",(account,revision,digest))
                        finally:db.execute("RESET ROLE")
                    def compact_page(revision=2,digest=nxt["digest"],after=1,limit=1,who=account):
                        db.execute("SET LOCAL ROLE bfit_customer_history_gateway")
                        try:return one(db,"SELECT bfit_account.customer_compact_event_page(%s::uuid,%s,%s,%s,%s) AS result",(who,revision,digest,after,limit))
                        finally:db.execute("RESET ROLE")
                    parts=p["partitions"]
                    def shadow_args(revision=1,head_digest=p["digest"],mixed_raw=p["raw"],part=parts[0]):
                        return (account,p["controlRevision"],p["consentGeneration"],p["sessionEpoch"],revision,head_digest,mixed_raw,part["manifestRaw"],part["manifestDigest"],Jsonb(part["pages"]),True,True)
                    def publish_shadow(a=None):
                        db.execute("SET LOCAL ROLE bfit_customer_native_write_gateway")
                        try:return one(db,"SELECT bfit_account.customer_publish_partition_shadow(%s::uuid,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) AS result",a or shadow_args())
                        finally:db.execute("RESET ROLE")
                    def read_shadow(revision=1,head_digest=p["digest"],part=parts[0],ordinal=-1,who=account):
                        db.execute("SET LOCAL ROLE bfit_customer_history_gateway")
                        try:return one(db,"SELECT bfit_account.customer_partition_shadow_read(%s::uuid,%s,%s,%s,%s) AS result",(who,revision,head_digest,part["manifestDigest"],ordinal))
                        finally:db.execute("RESET ROLE")
                    def lookup_shadow(entry_id,revision=1,head_digest=p["digest"],part=parts[0],who=account):
                        db.execute("SET LOCAL ROLE bfit_customer_history_gateway")
                        try:return one(db,"SELECT bfit_account.customer_partition_shadow_entry(%s::uuid,%s,%s,%s,%s) AS result",(who,revision,head_digest,part["manifestDigest"],entry_id))
                        finally:db.execute("RESET ROLE")
                    def check_index(part,revision,head_digest):
                        count=0
                        for i,(page_digest,body_value) in enumerate(part["pages"]):
                            for record in json.loads(body_value)["records"]:
                                entry=record["entry"]
                                assert lookup_shadow(entry["id"],revision,head_digest,part)=={"status":"partition-entry-ready","entryId":entry["id"],"ordinal":i,"sequence":record["sequence"],"pageDigest":page_digest,"entry":entry,"releaseAdmission":False}
                                count+=1
                        assert one(db,"SELECT count(*)=%s AS result FROM bfit_training_candidate.partition_entry_index WHERE account_id=%s AND head_revision=%s",(count,account,revision))
                    assert lookup_shadow("missing")==HOLD
                    assert read_shadow()==HOLD
                    initial_args=shadow_args()
                    assert publish_shadow(initial_args[:-2]+(True,False))==HOLD
                    assert publish_shadow(initial_args[:8]+("0"*64,)+initial_args[9:])==HOLD
                    assert publish_shadow(initial_args[:9]+(Jsonb([]),True,True))==HOLD
                    # Inject a link insert fault after manifest/page inserts.
                    # Nested savepoint rolls back all three new tables.
                    db.execute("CREATE TRIGGER bfit_partition_fault BEFORE INSERT ON bfit_training_candidate.partition_manifest_page FOR EACH ROW EXECUTE FUNCTION pg_temp.bfit_mixed_fault()")
                    try:
                        with db.transaction():
                            db.execute("SET LOCAL ROLE bfit_customer_native_write_gateway")
                            one(db,"SELECT bfit_account.customer_publish_partition_shadow(%s::uuid,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) AS result",initial_args)
                    except psycopg.errors.RaiseException:pass
                    else:raise AssertionError("partition fault unexpectedly committed")
                    for table in ("partition_page","partition_manifest","partition_manifest_page","partition_entry_index"):
                        assert one(db,"SELECT count(*)=0 AS result FROM bfit_training_candidate."+table+" WHERE account_id=%s",(account,))
                    db.execute("DROP TRIGGER bfit_partition_fault ON bfit_training_candidate.partition_manifest_page")
                    assert publish_shadow()=={"status":"shadow-published","revision":1,"manifestDigest":parts[0]["manifestDigest"],"releaseAdmission":False}
                    assert publish_shadow()["status"]=="replay-noop"
                    assert read_shadow()["raw"]==parts[0]["manifestRaw"]
                    for i,(digest_value,body_value) in enumerate(parts[0]["pages"]):
                        assert read_shadow(ordinal=i)=={"status":"partition-page-ready","ordinal":i,"digest":digest_value,"raw":body_value,"releaseAdmission":False}
                    check_index(parts[0],1,p["digest"])
                    first_id=json.loads(parts[0]["pages"][0][1])["records"][0]["entry"]["id"]
                    assert lookup_shadow(first_id,who=str(uuid4()))==HOLD

                    # Verify an actual generation transition and its old-lane
                    # fence, then rollback before the compact-chain scenario.
                    class CutoverRollback(Exception):pass
                    cut=p["cutover"]
                    cut_args=(account,str(uuid4()),p["controlRevision"],p["consentGeneration"],p["sessionEpoch"],p["digest"],p["raw"],parts[0]["manifestDigest"],cut["manifestRaw"],cut["manifestDigest"],cut["rootRaw"],cut["rootDigest"],True,True,True)
                    cut_stmt="SELECT bfit_account.customer_cutover_initial_partition(%s::uuid,%s::uuid,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) AS result"
                    def cutover(a=cut_args):
                        db.execute("SET LOCAL ROLE bfit_partition_migration_gateway")
                        try:return one(db,cut_stmt,a)
                        finally:db.execute("RESET ROLE")
                    def read_root(ordinal=-1,who=account,root_digest=cut["rootDigest"]):
                        db.execute("SET LOCAL ROLE bfit_customer_history_gateway")
                        try:return one(db,"SELECT bfit_account.customer_initial_partition_root_read(%s::uuid,%s,%s,%s) AS result",(who,root_digest,cut["manifestDigest"],ordinal))
                        finally:db.execute("RESET ROLE")
                    assert read_root()==HOLD
                    try:
                        with db.transaction():
                            assert cutover(cut_args[:-1]+(False,))==HOLD
                            assert cutover(cut_args[:7]+("0"*64,)+cut_args[8:])==HOLD
                            assert cutover(cut_args[:11]+("0"*64,)+cut_args[12:])==HOLD
                            assert cutover((str(uuid4()),*cut_args[1:]))==HOLD
                            # Last insert/update failure must not publish any
                            # generation-one head or leave orphan manifests.
                            db.execute("CREATE TRIGGER bfit_cutover_fault BEFORE UPDATE ON bfit_training_candidate.head FOR EACH ROW EXECUTE FUNCTION pg_temp.bfit_mixed_fault()")
                            try:
                                with db.transaction():
                                    db.execute("SET LOCAL ROLE bfit_partition_migration_gateway")
                                    one(db,cut_stmt,cut_args)
                            except psycopg.errors.RaiseException:pass
                            else:raise AssertionError("cutover fault unexpectedly committed")
                            db.execute("DROP TRIGGER bfit_cutover_fault ON bfit_training_candidate.head")
                            assert one(db,"SELECT generation=0 AND revision=1 AS result FROM bfit_training_candidate.head WHERE account_id=%s",(account,))
                            assert one(db,"SELECT count(*)=0 AS result FROM bfit_training_candidate.event WHERE account_id=%s",(account,))
                            assert one(db,"SELECT count(*)=1 AS result FROM bfit_training_candidate.partition_manifest WHERE account_id=%s",(account,))
                            assert cutover()=={"status":"partition-cutover-committed","revision":2,"generation":1,"digest":cut["rootDigest"],"releaseAdmission":False}
                            assert cutover()["status"]=="replay-noop"
                            assert cutover((account,str(uuid4()),*cut_args[2:]))==HOLD
                            assert append()==HOLD and compact_write()==HOLD and publish_shadow()==HOLD
                            assert call()==HOLD and receipt()==HOLD and history()==HOLD and history("snapshot")==HOLD
                            assert read_shadow()==HOLD and lookup_shadow(first_id)==HOLD
                            assert one(db,"SELECT generation=1 AND revision=2 AND digest=%s AS result FROM bfit_training_candidate.head WHERE account_id=%s",(cut["rootDigest"],account))
                            assert one(db,"SELECT body->>'rootRaw' AS result FROM bfit_training_candidate.event WHERE account_id=%s AND revision=2",(account,))==cut["rootRaw"]
                            assert one(db,"SELECT raw AS result FROM bfit_training_candidate.partition_manifest WHERE account_id=%s AND head_revision=2",(account,))==cut["manifestRaw"]
                            assert one(db,"SELECT digest AS result FROM bfit_training_candidate.anchor WHERE account_id=%s AND revision=1",(account,))==p["digest"]
                            assert one(db,"SELECT digest AS result FROM bfit_training_candidate.initial_receipt WHERE account_id=%s",(account,))==p["digest"]
                            assert one(db,"SELECT count(*)=%s AS result FROM bfit_training_candidate.partition_page WHERE account_id=%s",(len(parts[0]["pages"]),account))
                            root_packet=read_root()
                            assert root_packet["status"]=="partition-root-ready" and root_packet["generation"]==1 and root_packet["revision"]==2
                            assert root_packet["rootRaw"]==cut["rootRaw"] and root_packet["manifestRaw"]==cut["manifestRaw"]
                            assert root_packet["legacyAnchor"]["digest"]==p["digest"] and root_packet["legacyAnchor"]["body"]["rows"]==rows
                            assert root_packet["initialReceipt"]["digest"]==p["digest"]
                            for i,(page_digest,body_value) in enumerate(parts[0]["pages"]):
                                assert read_root(i)=={"status":"partition-page-ready","ordinal":i,"digest":page_digest,"raw":body_value,"releaseAdmission":False}
                            assert read_root(who=str(uuid4()))==HOLD and read_root(root_digest="0"*64)==HOLD and read_root(4096)==HOLD
                            print("BFIT_INITIAL_PARTITION_ROOT_READ_PASS; exact retained legacy receipt, root, manifest and indexed pages; no restore")
                            verified=subprocess.run(["node",str(ROOT/"check-customer-partition-initial-root.fixture.mjs")],input=raw(dict(subject=SUBJECT,account=account,rootDigest=cut["rootDigest"],manifestDigest=cut["manifestDigest"],legacyDigest=p["digest"],legacySourceDigest=p["sourceDigest"],legacyRequest=args[1],packet=root_packet,pages=parts[0]["pages"])),text=True,capture_output=True,timeout=15)
                            assert verified.returncode==0,"independent partition root integrity verification failed"
                            assert "BFIT_INITIAL_PARTITION_ROOT_INTEGRITY_PASS;" in verified.stdout
                            print(verified.stdout.strip())


                            generated_mutations=subprocess.run(["node",str(ROOT/"check-customer-partition-mutations.fixture.mjs")],input=raw(dict(subject=SUBJECT,cutover=cut,pages=parts[0]["pages"],expectedNextFood=dict(nr)[food[0][0]],entry=json.loads(delta["entryRaw"]))),text=True,capture_output=True,timeout=30)
                            assert generated_mutations.returncode==0,"native-reviewed partition mutation generation failed"
                            generated=json.loads(generated_mutations.stdout)
                            mutations=generated["mutations"]
                            assert len(generated["metadata"])==5
                            assert len(mutations)==6
                            mutation_stmt="SELECT bfit_account.customer_mutate_partition_diary(%s::uuid,%s::uuid,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) AS result"
                            def mutate(a):
                                db.execute("SET LOCAL ROLE bfit_partition_write_gateway")
                                try:return one(db,mutation_stmt,a)
                                finally:db.execute("RESET ROLE")

                            def current_read(revision,root_digest,manifest_digest,ordinal=-1,who=account):
                                db.execute("SET LOCAL ROLE bfit_customer_history_gateway")
                                try:return one(db,"SELECT bfit_account.customer_partition_current_read(%s::uuid,%s,%s,%s,%s) AS result",(who,revision,root_digest,manifest_digest,ordinal))
                                finally:db.execute("RESET ROLE")
                            assert current_read(2,cut["rootDigest"],cut["manifestDigest"])["rootRaw"]==cut["rootRaw"]
                            stored_pages=set(d for d,_ in parts[0]["pages"])
                            tested_unrelated=0
                            previous_manifest=json.loads(cut["manifestRaw"])
                            for item in mutations:
                                request=str(uuid4())
                                ma=(account,request,p["controlRevision"],p["consentGeneration"],p["sessionEpoch"],item["baseRevision"],item["baseDigest"],item["manifestRaw"],item["manifestDigest"],Jsonb(item["newPages"]),item["rootRaw"],item["rootDigest"],item["actionRaw"],True,True)
                                assert mutate(ma[:-1]+(False,))==HOLD
                                assert mutate(ma[:6]+("0"*64,)+ma[7:])==HOLD
                                assert mutate(ma[:12]+("{}",True,True))==HOLD
                                next_manifest=json.loads(item["manifestRaw"])
                                old_descriptors={d["digest"]:d for d in previous_manifest["pages"]}
                                retained=[d for d in next_manifest["pages"] if d["digest"] in old_descriptors and d==old_descriptors[d["digest"]]]
                                if retained:
                                    # Attempt to silently drop a retained page and recompute
                                    # the manifest/root digests. No valid scoped mutation can
                                    # lose unrelated records even with internally matching hashes.
                                    bad_manifest=json.loads(item["manifestRaw"])
                                    bad_manifest["pages"].remove(retained[0])
                                    bad_raw=raw(bad_manifest);bad_digest=sha(bad_raw)
                                    bad_root=json.loads(item["rootRaw"]);bad_root["nutritionManifestDigest"]=bad_digest
                                    bad_root_raw=raw(bad_root)
                                    assert mutate(ma[:7]+(bad_raw,bad_digest,ma[9],bad_root_raw,sha(bad_root_raw),*ma[12:]))==HOLD
                                    tested_unrelated+=1
                                previous_manifest=next_manifest

                                db.execute("CREATE TRIGGER bfit_mutation_fault BEFORE UPDATE ON bfit_training_candidate.head FOR EACH ROW EXECUTE FUNCTION pg_temp.bfit_mixed_fault()")
                                try:
                                    with db.transaction():
                                        db.execute("SET LOCAL ROLE bfit_partition_write_gateway")
                                        one(db,mutation_stmt,ma)
                                except psycopg.errors.RaiseException:pass
                                else:raise AssertionError("partition mutation fault unexpectedly committed")
                                db.execute("DROP TRIGGER bfit_mutation_fault ON bfit_training_candidate.head")
                                assert one(db,"SELECT generation=1 AND revision=%s AND digest=%s AS result FROM bfit_training_candidate.head WHERE account_id=%s",(item["baseRevision"],item["baseDigest"],account))
                                rev=item["baseRevision"]+1
                                assert one(db,"SELECT count(*)=0 AS result FROM bfit_training_candidate.partition_manifest WHERE account_id=%s AND head_revision=%s",(account,rev))
                                assert mutate(ma)=={"status":"partition-mutation-committed","revision":rev,"generation":1,"digest":item["rootDigest"],"releaseAdmission":False}
                                assert mutate(ma)["status"]=="replay-noop"
                                assert mutate((account,str(uuid4()),*ma[2:]))==HOLD
                                assert one(db,"SELECT raw AS result FROM bfit_training_candidate.partition_manifest WHERE account_id=%s AND head_revision=%s",(account,rev))==item["manifestRaw"]
                                assert one(db,"SELECT body->>'rootRaw' AS result FROM bfit_training_candidate.event WHERE account_id=%s AND revision=%s",(account,rev))==item["rootRaw"]
                                assert current_read(rev,item["rootDigest"],item["manifestDigest"])=={"status":"partition-current-root-ready","revision":rev,"generation":1,"rootRaw":item["rootRaw"],"manifestRaw":item["manifestRaw"],"releaseAdmission":False}
                                for i,(page_digest,body_value) in enumerate(item["pages"]):
                                    assert current_read(rev,item["rootDigest"],item["manifestDigest"],i)=={"status":"partition-page-ready","ordinal":i,"digest":page_digest,"raw":body_value,"releaseAdmission":False}
                                assert current_read(rev,item["rootDigest"],item["manifestDigest"],who=str(uuid4()))==HOLD
                                assert current_read(rev,item["rootDigest"],"0"*64)==HOLD
                                assert current_read(2,cut["rootDigest"],cut["manifestDigest"])==HOLD
                                retrieved=db.execute("SELECT pp.digest,pp.raw FROM bfit_training_candidate.partition_manifest_page mp JOIN bfit_training_candidate.partition_page pp USING(account_id,digest) WHERE mp.account_id=%s AND mp.head_revision=%s ORDER BY mp.ordinal",(account,rev)).fetchall()
                                assert [[r["digest"],r["raw"]] for r in retrieved]==item["pages"]
                                stored_pages.update(d for d,_ in item["newPages"])
                                assert one(db,"SELECT count(*)=%s AS result FROM bfit_training_candidate.partition_page WHERE account_id=%s",(len(stored_pages),account))
                                assert append()==HOLD and compact_write()==HOLD
                            assert rev==8 and read_root()==HOLD
                            assert tested_unrelated>=1
                            # Actual extra first-pistol-squat browser row joins
                            # the same account head without changing nutrition.
                            before_workout=json.loads(item["rootRaw"])
                            added=p["family"]
                            workout_rows=[r for r in json.loads(added["raw"]) if r[0]!=food[0][0]]
                            assert len(workout_rows)==len(before_workout["workouts"])+1
                            assert all(r in workout_rows for r in before_workout["workouts"])
                            workout_root=dict(before_workout,revision=rev+1,workouts=workout_rows,workoutDigest=sha(raw(workout_rows)))
                            workout_raw=raw(workout_root);workout_digest=sha(workout_raw)
                            workout_args=(account,str(uuid4()),p["controlRevision"],p["consentGeneration"],p["sessionEpoch"],rev,item["rootDigest"],workout_raw,workout_digest,added["sourceDigest"],True,True)
                            workout_stmt="SELECT bfit_account.customer_add_partition_workout(%s::uuid,%s::uuid,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) AS result"
                            def add_workout(a=workout_args):
                                db.execute("SET LOCAL ROLE bfit_partition_write_gateway")
                                try:return one(db,workout_stmt,a)
                                finally:db.execute("RESET ROLE")
                            assert add_workout(workout_args[:-1]+(False,))==HOLD
                            assert add_workout((account,request,*workout_args[2:]))==HOLD
                            assert add_workout(workout_args[:8]+("0"*64,)+workout_args[9:])==HOLD
                            db.execute("CREATE TRIGGER bfit_workout_fault BEFORE UPDATE ON bfit_training_candidate.head FOR EACH ROW EXECUTE FUNCTION pg_temp.bfit_mixed_fault()")
                            try:
                                with db.transaction():
                                    db.execute("SET LOCAL ROLE bfit_partition_write_gateway")
                                    one(db,workout_stmt,workout_args)
                            except psycopg.errors.RaiseException:pass
                            else:raise AssertionError("workout partition fault unexpectedly committed")
                            db.execute("DROP TRIGGER bfit_workout_fault ON bfit_training_candidate.head")
                            assert one(db,"SELECT revision=%s AND digest=%s AS result FROM bfit_training_candidate.head WHERE account_id=%s",(rev,item["rootDigest"],account))
                            assert add_workout()=={"status":"partition-workout-committed","revision":rev+1,"generation":1,"digest":workout_digest,"releaseAdmission":False}
                            assert add_workout()["status"]=="replay-noop"
                            assert add_workout((account,str(uuid4()),*workout_args[2:]))==HOLD
                            assert current_read(rev+1,workout_digest,item["manifestDigest"])["manifestRaw"]==item["manifestRaw"]
                            assert current_read(rev+1,workout_digest,item["manifestDigest"])["rootRaw"]==workout_raw
                            for i,(page_digest,body_value) in enumerate(item["pages"]):
                                assert current_read(rev+1,workout_digest,item["manifestDigest"],i)["raw"]==body_value
                            assert one(db,"SELECT count(*)=%s AS result FROM bfit_training_candidate.partition_page WHERE account_id=%s",(len(stored_pages),account))
                            rev+=1
                            item=dict(item,rootDigest=workout_digest,rootRaw=workout_raw)
                            print("BFIT_PARTITION_WORKOUT_ADD_SQL_PASS; actual pistol family; identical nutrition pages; shared intent denial; atomic rollback")
                            # Independently replayed third native session, captured
                            # from the sealed browser, not fabricated SQL history.
                            evidence=p["workoutUpdate"]
                            changed=evidence["rows"];prior_workouts=json.loads(workout_raw)["workouts"]
                            assert len(changed)==len(prior_workouts)
                            assert set(dict(changed))==set(dict(prior_workouts))
                            assert [k for k,v in prior_workouts if dict(changed)[k]!=v]==[evidence["key"]]
                            old_record=json.loads(dict(prior_workouts)[evidence["key"]])
                            new_record=json.loads(dict(changed)[evidence["key"]])
                            assert len(new_record["history"])==len(old_record["history"])+1
                            assert new_record["history"][:-1]==old_record["history"]
                            updated_root=dict(json.loads(workout_raw),revision=rev+1,workouts=changed,workoutDigest=sha(raw(changed)))
                            updated_raw=raw(updated_root);updated_digest=sha(updated_raw)
                            ua=(account,str(uuid4()),p["controlRevision"],p["consentGeneration"],p["sessionEpoch"],rev,workout_digest,updated_raw,updated_digest,evidence["sourceDigest"],True,True)
                            update_stmt=workout_stmt.replace("customer_add_partition_workout","customer_update_partition_workout")
                            def update_workout(a=ua):
                                db.execute("SET LOCAL ROLE bfit_partition_write_gateway")
                                try:return one(db,update_stmt,a)
                                finally:db.execute("RESET ROLE")
                            assert update_workout(ua[:-1]+(False,))==HOLD
                            assert update_workout((account,workout_args[1],*ua[2:]))==HOLD
                            assert update_workout((account,request,*ua[2:]))==HOLD
                            assert update_workout(ua[:8]+("0"*64,)+ua[9:])==HOLD
                            assert add_workout(ua)==HOLD
                            bad=dict(updated_root,workouts=prior_workouts,workoutDigest=sha(raw(prior_workouts)))
                            bad_raw=raw(bad)
                            assert update_workout(ua[:7]+(bad_raw,sha(bad_raw),*ua[9:]))==HOLD
                            db.execute("CREATE TRIGGER bfit_workout_update_fault BEFORE UPDATE ON bfit_training_candidate.head FOR EACH ROW EXECUTE FUNCTION pg_temp.bfit_mixed_fault()")
                            try:
                                with db.transaction():
                                    db.execute("SET LOCAL ROLE bfit_partition_write_gateway")
                                    one(db,update_stmt,ua)
                            except psycopg.errors.RaiseException:pass
                            else:raise AssertionError("workout update fault unexpectedly committed")
                            db.execute("DROP TRIGGER bfit_workout_update_fault ON bfit_training_candidate.head")
                            assert one(db,"SELECT revision=%s AND digest=%s AS result FROM bfit_training_candidate.head WHERE account_id=%s",(rev,workout_digest,account))
                            assert one(db,"SELECT count(*)=0 AS result FROM bfit_training_candidate.partition_manifest WHERE account_id=%s AND head_revision=%s",(account,rev+1))
                            assert update_workout()=={"status":"partition-workout-committed","revision":rev+1,"generation":1,"digest":updated_digest,"releaseAdmission":False}
                            assert update_workout()["status"]=="replay-noop"
                            assert update_workout((account,str(uuid4()),*ua[2:]))==HOLD
                            assert current_read(rev+1,updated_digest,item["manifestDigest"])["manifestRaw"]==item["manifestRaw"]
                            assert current_read(rev+1,updated_digest,item["manifestDigest"])["rootRaw"]==updated_raw
                            assert current_read(rev,workout_digest,item["manifestDigest"])==HOLD
                            for i,(page_digest,body_value) in enumerate(item["pages"]):
                                assert current_read(rev+1,updated_digest,item["manifestDigest"],i)["raw"]==body_value
                            assert one(db,"SELECT count(*)=%s AS result FROM bfit_training_candidate.partition_page WHERE account_id=%s",(len(stored_pages),account))
                            rev+=1
                            item=dict(item,rootDigest=updated_digest,rootRaw=updated_raw)
                            print("BFIT_PARTITION_WORKOUT_UPDATE_SQL_PASS; actual third session; previous history preserved; unchanged nutrition; atomic rollback")
                            metadata_stmt="SELECT bfit_account.customer_update_partition_metadata(%s::uuid,%s::uuid,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) AS result"
                            def publish_metadata(a):
                                db.execute("SET LOCAL ROLE bfit_partition_write_gateway")
                                try:return one(db,metadata_stmt,a)
                                finally:db.execute("RESET ROLE")
                            trusted_metadata=[]
                            for m in generated["metadata"]:
                                old_manifest=json.loads(item["manifestRaw"])
                                nm=json.loads(m["manifestRaw"])
                                assert nm["pages"]==old_manifest["pages"]
                                assert nm["nextSequence"]==old_manifest["nextSequence"] and nm["retiredIds"]==old_manifest["retiredIds"]
                                rr=raw(dict(json.loads(item["rootRaw"]),revision=rev+1,nutritionManifestDigest=m["manifestDigest"]))
                                rd=sha(rr)
                                metadata_args=(account,str(uuid4()),p["controlRevision"],p["consentGeneration"],p["sessionEpoch"],rev,item["rootDigest"],rr,rd,m["manifestRaw"],m["manifestDigest"],m["commandRaw"],True,True)
                                assert publish_metadata(metadata_args[:-1]+(False,))==HOLD
                                assert publish_metadata((account,workout_args[1],*metadata_args[2:]))==HOLD
                                assert publish_metadata((account,request,*metadata_args[2:]))==HOLD
                                assert publish_metadata(metadata_args[:10]+("0"*64,)+metadata_args[11:])==HOLD
                                bad=dict(nm,pages=[])
                                br=raw(bad);bd=sha(br)
                                badroot=raw(dict(json.loads(rr),nutritionManifestDigest=bd))
                                assert publish_metadata(metadata_args[:7]+(badroot,sha(badroot),br,bd,*metadata_args[11:]))==HOLD
                                db.execute("CREATE TRIGGER bfit_meta_fault BEFORE UPDATE ON bfit_training_candidate.head FOR EACH ROW EXECUTE FUNCTION pg_temp.bfit_mixed_fault()")
                                try:
                                    with db.transaction():
                                        db.execute("SET LOCAL ROLE bfit_partition_write_gateway")
                                        one(db,metadata_stmt,metadata_args)
                                except psycopg.errors.RaiseException:pass
                                else:raise AssertionError("metadata fault unexpectedly committed")
                                db.execute("DROP TRIGGER bfit_meta_fault ON bfit_training_candidate.head")
                                assert one(db,"SELECT revision=%s AND digest=%s AS result FROM bfit_training_candidate.head WHERE account_id=%s",(rev,item["rootDigest"],account))
                                assert one(db,"SELECT count(*)=0 AS result FROM bfit_training_candidate.partition_manifest WHERE account_id=%s AND head_revision=%s",(account,rev+1))
                                assert publish_metadata(metadata_args)=={"status":"partition-metadata-committed","revision":rev+1,"generation":1,"digest":rd,"releaseAdmission":False}
                                trusted_metadata.append(dict(subject=SUBJECT,account=account,revision=rev+1,request=metadata_args[1],
                                    commandDigest=sha(m["commandRaw"]),context=generated["context"],contextDigest=sha(raw(generated["context"]))))
                                assert publish_metadata(metadata_args)["status"]=="replay-noop"
                                assert publish_metadata((account,str(uuid4()),*metadata_args[2:]))==HOLD
                                assert current_read(rev,item["rootDigest"],item["manifestDigest"])==HOLD
                                assert current_read(rev+1,rd,m["manifestDigest"])["manifestRaw"]==m["manifestRaw"]
                                assert current_read(rev+1,rd,m["manifestDigest"])["rootRaw"]==rr
                                for i,(page_digest,body_value) in enumerate(item["pages"]):
                                    assert current_read(rev+1,rd,m["manifestDigest"],i)["raw"]==body_value
                                assert one(db,"SELECT count(*)=%s AS result FROM bfit_training_candidate.partition_page WHERE account_id=%s",(len(stored_pages),account))
                                rev+=1
                                item=dict(item,rootDigest=rd,rootRaw=rr,manifestDigest=m["manifestDigest"],manifestRaw=m["manifestRaw"])
                            print("BFIT_PARTITION_METADATA_SQL_PASS; five native-reviewed commands; unchanged workout and diary; cross-domain intents; exact rollback")
                            export_head=current_read(rev,item["rootDigest"],item["manifestDigest"])
                            export_pages=[current_read(rev,item["rootDigest"],item["manifestDigest"],i) for i in range(len(item["pages"]))]
                            export_context=dict(subject=SUBJECT,account=account,session=SESSION,identityRevision=p["controlRevision"],epoch=p["sessionEpoch"],lifecycle="active")
                            def discover_export(who=account):
                                db.execute("SET LOCAL ROLE bfit_customer_history_gateway")
                                try:return one(db,"SELECT bfit_account.customer_partition_export_context(%s::uuid) AS result",(who,))
                                finally:db.execute("RESET ROLE")
                            export_trusted_head=dict(revision=rev,generation=1,digest=item["rootDigest"],manifestDigest=item["manifestDigest"])
                            export_discovered=discover_export()
                            assert export_discovered==dict(status="partition-export-context-ready",context=export_context,trustedHead=export_trusted_head,releaseAdmission=False)
                            assert discover_export(str(uuid4()))==HOLD and discover_export(None)==HOLD
                            class ExportContextRollback(Exception):pass
                            try:
                                with db.transaction():
                                    db.execute("UPDATE bfit_account.identity SET lifecycle='paused',revision=revision+1 WHERE account_id=%s",(account,))
                                    db.execute("UPDATE bfit_training_candidate.consent SET enabled=false,revision=revision+1,epoch=epoch+1 WHERE account_id=%s",(account,))
                                    paused_export=discover_export()
                                    assert paused_export["context"]==dict(export_context,lifecycle="paused",identityRevision=p["controlRevision"]+1,epoch=p["sessionEpoch"]+1)
                                    assert paused_export["trustedHead"]==export_trusted_head
                                    raise ExportContextRollback()
                            except ExportContextRollback:pass
                            try:
                                with db.transaction():
                                    set_claims(db,dict(claims(db),session_id=str(uuid4())))
                                    assert discover_export()==HOLD
                                    raise ExportContextRollback()
                            except ExportContextRollback:pass
                            assert discover_export()==export_discovered

                            # Keep restricted history reads in this uncommitted fixture. The
                            # child can request only the current account and pinned head.
                            import selectors
                            packet_for_export=dict(subject=SUBJECT,account=account,trustedHead=export_trusted_head,head=export_head,pages=export_pages,context=export_context)
                            export_test=subprocess.Popen(["node",str(ROOT/"check-customer-partition-export.fixture.mjs"),"--sql-readback"],stdin=subprocess.PIPE,stdout=subprocess.PIPE,bufsize=0)
                            try:
                                with db.transaction(), selectors.DefaultSelector() as poll:
                                    poll.register(export_test.stdout,selectors.EVENT_READ)
                                    def respond(value):
                                        data=memoryview((raw(value)+"\n").encode())
                                        while data:
                                            sent=export_test.stdin.write(data)
                                            assert sent
                                            data=data[sent:]
                                    respond(packet_for_export)
                                    armed=changed=denied=False
                                    markers=set()
                                    archive_digest=None
                                    for _ in range(100):
                                        assert poll.select(30),"export fixture response timeout"
                                        line=export_test.stdout.readline(2048).decode().strip()
                                        if not line:break
                                        if line.startswith("DIGEST "):
                                            archive_digest=line[7:]
                                            assert len(archive_digest)==64 and int(archive_digest,16)>0
                                            continue
                                        if line.startswith("BFIT_"):
                                            marker=line.split(";")[0]
                                            markers.add(marker)
                                            print(marker+"; disposable SQL fixture")
                                            continue
                                        assert line.startswith("READ ")
                                        kind,ordinal=json.loads(line[5:])
                                        if kind=="change-session-after-page":
                                            assert not armed and ordinal is None
                                            armed=True
                                            respond(True)
                                            continue
                                        if kind=="context":
                                            assert ordinal is None
                                            result=discover_export()
                                        else:
                                            assert kind=="read" and type(ordinal) is int and -1<=ordinal<len(export_pages)
                                            result=current_read(rev,item["rootDigest"],item["manifestDigest"],ordinal)
                                        if changed:
                                            assert result==HOLD
                                            denied=True
                                        elif armed and ordinal==0:
                                            assert result==export_pages[0]
                                            set_claims(db,dict(claims(db),session_id=str(uuid4())))
                                            changed=True
                                        respond(result)
                                    export_test.stdin.close()
                                    assert export_test.wait(timeout=5)==0
                                    assert changed and denied and {"BFIT_PARTITION_EXPORT_REVIEW_PASS","BFIT_EXPORT_SQL_FETCH_PASS","BFIT_WORKER_RETRY_PASS"}<=markers
                                    raise ExportContextRollback()
                            except ExportContextRollback:pass
                            finally:
                                if export_test.poll() is None:export_test.kill();export_test.wait(timeout=5)
                                export_test.stdin.close()
                                export_test.stdout.close()
                            assert discover_export()==export_discovered




                            def history_page(revision=rev,digest=item["rootDigest"],after=2,limit=2,who=account):
                                db.execute("SET LOCAL ROLE bfit_customer_history_gateway")
                                try:return one(db,"SELECT bfit_account.customer_partition_event_page(%s::uuid,%s,%s,%s,%s) AS result",(who,revision,digest,after,limit))
                                finally:db.execute("RESET ROLE")
                            history_pages=[];cursor=2
                            while cursor<rev:
                                page=history_page(after=cursor)
                                assert page["status"]=="partition-event-page-ready" and page["nextAfter"]>cursor
                                cursor=page["nextAfter"];history_pages.append(page)
                            assert len(history_pages)==7 and history_pages[-1]["complete"] is True
                            assert history_page(after=rev)["events"]==[]
                            for bad_page in [history_page(after=1),history_page(after=rev+1),history_page(limit=17),history_page(who=str(uuid4())),history_page(digest="0"*64),history_page(revision=2,digest=cut["rootDigest"])]:
                                assert bad_page==HOLD
                            reviewed_history=subprocess.run(["node",str(ROOT/"check-customer-partition-history.fixture.mjs")],input=raw(dict(subject=SUBJECT,account=account,initial=dict(**cut,pages=parts[0]["pages"]),trustedInitialDigest=cut["rootDigest"],trustedHead=dict(subject=SUBJECT,account=account,revision=rev,generation=1,digest=item["rootDigest"]),pages=history_pages,finalManifestDigest=item["manifestDigest"],metadataContext=trusted_metadata)),text=True,capture_output=True,timeout=30)
                            assert reviewed_history.returncode==0,"independent partition history review failed"
                            assert "BFIT_PARTITION_HISTORY_SQL_PASS;" in reviewed_history.stdout
                            print(reviewed_history.stdout.strip())
                            # Disposable deletion review simulation only: no hosted identity mutation.
                            db.execute((ROOT/"customer-partition-purge-candidate.sql").read_text())
                            # Install exact private state schema only when not already present.
                            # Its installer requires the disabled release gate.
                            if one(db,"SELECT to_regnamespace('bfit_customer_state') IS NULL AS result"):
                                db.execute("UPDATE bfit_account.customer_release_gate SET enabled=false")
                                private_state=(ROOT/"customer-hosted-state-dormant-candidate.sql").read_text()
                                db.execute(private_state.replace("BEGIN;","",1).rsplit("COMMIT;",1)[0])
                                db.execute("UPDATE bfit_account.customer_release_gate SET enabled=true")
                            db.execute((ROOT/"customer-deletion-credential-fence-candidate.sql").read_text())
                            retire_sig="bfit_account.customer_retire_reviewed_credentials(uuid,uuid,bigint,bigint,bigint,boolean)"
                            retire_stmt="SELECT bfit_account.customer_retire_reviewed_credentials(%s::uuid,%s::uuid,%s,%s,%s,%s) AS result"
                            credential_refs=[sha("deletion-fixture-"+str(i)) for i in range(3)]
                            foreign_account,foreign_subject,foreign_session=str(uuid4()),str(uuid4()),str(uuid4())
                            credential_insert="INSERT INTO bfit_customer_state.credential(ref,account,subject,session,generation,issued_at,expires_at,local_until,state,nonce,ciphertext) VALUES(%s,%s,%s,%s,0,1,61,121,%s,%s,%s)"
                            for ref_value,acct,subj,sess,state_value in [(credential_refs[0],account,SUBJECT,SESSION,"ready"),(credential_refs[1],account,SUBJECT,str(uuid4()),"pending"),(credential_refs[2],foreign_account,foreign_subject,foreign_session,"ready")]:
                                db.execute(credential_insert,(ref_value,acct,subj,sess,state_value,b"0"*12,b"1"*17))
                            ticket_time=one(db,"SELECT floor(extract(epoch FROM clock_timestamp()))::bigint AS result")
                            for ref in credential_refs:
                                db.execute("INSERT INTO bfit_customer_state.confirmation VALUES (%s,%s,%s,%s,%s)",(sha("token"+ref),sha("binding"+ref),sha(ref),ticket_time,ticket_time+120))
                            def ticket_count():
                                return one(db,"SELECT count(*) AS result FROM bfit_customer_state.confirmation WHERE session_hash=ANY(%s)",([sha(ref) for ref in credential_refs],))
                            assert ticket_count()==3
                            def credential_status():
                                return [one(db,"SELECT state AS result FROM bfit_customer_state.credential WHERE ref=%s",(ref_value,)) for ref_value in credential_refs]
                            assert credential_status()==["ready","pending","ready"]
                            db.execute((ROOT/"customer-credential-issuance-guard-candidate.sql").read_text())
                            db.execute((ROOT/"customer-reviewed-deletion-candidate.sql").read_text())
                            # Ordinary private gateway, not the fixture administrator.
                            def credential_gateway(statement,params=()):
                                with db.transaction():
                                    db.execute("SET LOCAL ROLE bfit_customer_state_gateway")
                                    result=db.execute(statement,params).rowcount
                                    db.execute("RESET ROLE")
                                    return result
                            def issuance_held(statement,params):
                                try:credential_gateway(statement,params)
                                except psycopg.errors.InsufficientPrivilege:pass
                                else:raise AssertionError("credential issuance unexpectedly allowed")
                            assert credential_gateway("UPDATE bfit_customer_state.credential SET generation=generation+1 WHERE ref=%s",(credential_refs[0],))==1
                            issuance_held(credential_insert,(sha("foreign-issuance"),account,foreign_subject,str(uuid4()),"ready",b"0"*12,b"1"*17))
                            issuance_held(credential_insert,(sha("unknown-issuance"),str(uuid4()),SUBJECT,str(uuid4()),"ready",b"0"*12,b"1"*17))
                            # Positive insert, rolled back to preserve the original fixture inventory.
                            class IssuanceRollback(Exception):pass
                            try:
                                with db.transaction():
                                    assert credential_gateway(credential_insert,(sha("valid-issuance"),account,SUBJECT,str(uuid4()),"ready",b"0"*12,b"1"*17))==1
                                    raise IssuanceRollback()
                            except IssuanceRollback:pass
                            assert one(db,"SELECT count(*)=0 AS result FROM bfit_customer_state.credential WHERE ref=%s",(sha("valid-issuance"),))

                            purge_sig="bfit_account.customer_purge_reviewed_training(uuid,uuid,bigint,bigint,bigint,boolean)"
                            db.execute("CREATE ROLE bfit_partition_purge_fixture NOLOGIN NOINHERIT NOBYPASSRLS")
                            for role in ("anon","authenticated","service_role","authenticator","bfit_customer_native_write_gateway","bfit_customer_history_gateway","bfit_customer_receipt_gateway","bfit_partition_write_gateway","bfit_partition_migration_gateway","bfit_partition_purge_fixture"):
                                assert not one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",(role,purge_sig))
                            db.execute("GRANT USAGE ON SCHEMA bfit_account TO bfit_partition_purge_fixture")
                            db.execute("GRANT EXECUTE ON FUNCTION "+purge_sig+" TO bfit_partition_purge_fixture")
                            for role in ("anon","authenticated","service_role","authenticator","bfit_customer_state_gateway","bfit_customer_native_write_gateway","bfit_customer_history_gateway","bfit_partition_write_gateway","bfit_partition_purge_fixture"):
                                assert not one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",(role,retire_sig))
                            db.execute("GRANT EXECUTE ON FUNCTION "+retire_sig+" TO bfit_partition_purge_fixture")
                            combined_sig="bfit_account.customer_complete_reviewed_deletion(uuid,uuid,bigint,bigint,bigint,boolean)"
                            combined_stmt="SELECT bfit_account.customer_complete_reviewed_deletion(%s::uuid,%s::uuid,%s,%s,%s,%s) AS result"
                            # Test exact candidate gateway, not a fixture-only substitute.
                            for role in ("anon","authenticated","service_role","authenticator","bfit_customer_state_gateway","bfit_customer_native_write_gateway","bfit_customer_history_gateway","bfit_customer_control_gateway","bfit_partition_write_gateway","bfit_partition_purge_fixture"):
                                assert not one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",(role,combined_sig))
                            db.execute((ROOT/"customer-reviewed-deletion-gateway-candidate.sql").read_text())
                            assert one(db,"SELECT has_function_privilege(%s,%s,\x27EXECUTE\x27) AS result",("bfit_reviewed_deletion_gateway",combined_sig))
                            for sub_sig in (purge_sig,retire_sig):
                                assert not one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",("bfit_reviewed_deletion_gateway",sub_sig))


                            purge_stmt="SELECT bfit_account.customer_purge_reviewed_training(%s::uuid,%s::uuid,%s,%s,%s,%s) AS result"
                            purge_args=(account,SUBJECT,p["controlRevision"]+1,p["consentGeneration"]+1,p["sessionEpoch"]+1,True)
                            def purge(a=purge_args):
                                db.execute("SET LOCAL ROLE bfit_partition_purge_fixture")
                                try:return one(db,purge_stmt,a)
                                finally:db.execute("RESET ROLE")
                            purge_tables=("partition_entry_index","partition_manifest_page","partition_manifest","partition_page","initial_receipt","anchor","event","head")
                            def purge_counts():
                                return [one(db,"SELECT count(*) AS result FROM bfit_training_candidate."+t+" WHERE account_id=%s",(account,)) for t in purge_tables]

                            def retire(a=purge_args):
                                db.execute("SET LOCAL ROLE bfit_partition_purge_fixture")
                                try:return one(db,retire_stmt,a)
                                finally:db.execute("RESET ROLE")
                            def combined_delete(a=purge_args):
                                db.execute("SET LOCAL ROLE bfit_reviewed_deletion_gateway")
                                try:return one(db,combined_stmt,a)
                                finally:db.execute("RESET ROLE")
                            db.execute((ROOT/"customer-reviewed-deletion-job-candidate.sql").read_text())
                            job_sig="bfit_account.customer_complete_reviewed_deletion_job(uuid,uuid,uuid,bigint,bigint,bigint,text,boolean)"
                            job_stmt="SELECT bfit_account.customer_complete_reviewed_deletion_job(%s::uuid,%s::uuid,%s::uuid,%s,%s,%s,%s,%s) AS result"
                            for role in ("anon","authenticated","service_role","authenticator","bfit_reviewed_deletion_gateway","bfit_customer_control_gateway","bfit_customer_state_gateway","bfit_customer_history_gateway","bfit_partition_write_gateway"):
                                assert not one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",(role,job_sig))
                            db.execute((ROOT/"customer-deletion-job-gateway-candidate.sql").read_text())
                            assert one(db,"SELECT has_function_privilege(%s,%s,\x27EXECUTE\x27) AS result",("bfit_deletion_job_gateway",job_sig))
                            assert not one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",("bfit_deletion_job_gateway",combined_sig))
                            assert not one(db,"SELECT has_table_privilege('bfit_deletion_job_gateway','bfit_deletion_job.job','SELECT,INSERT,UPDATE,DELETE') AS result")
                            job_id=str(uuid4())
                            job_args=(job_id,*purge_args[:-1],sha("fictional reviewed deletion"),True)
                            def job_delete(a=job_args):
                                db.execute("SET LOCAL ROLE bfit_deletion_job_gateway")
                                try:return one(db,job_stmt,a)
                                finally:db.execute("RESET ROLE")
                            def job_count():
                                return one(db,"SELECT count(*) AS result FROM bfit_deletion_job.job")
                            assert job_delete()==HOLD and job_count()==0
                            assert combined_delete()==HOLD
                            assert retire()==HOLD and credential_status()==["ready","pending","ready"]
                            before_purge=purge_counts()
                            assert all(n>0 for n in before_purge)
                            assert purge()==HOLD and purge_counts()==before_purge
                            if stage:
                                # Second pass only, in the ephemeral Actions service. Make
                                # the tested rows visible to independent restricted logins.
                                assert archive_digest and export_discovered==discover_export()
                                db.execute((ROOT/"customer-reviewed-deletion-worker-candidate.sql").read_text())
                                db.execute("UPDATE bfit_account.customer_release_gate SET enabled=false")
                                return dict(populated=True,account=account,revision=rev,archiveDigest=archive_digest,initialIntent=dict(operation="mixed-initial-receipt",account=account,request=args[1],sourceDigest=p["sourceDigest"],nextDigest=p["digest"])),job_stmt,job_args
                            db.execute("UPDATE bfit_account.identity SET lifecycle='deletion-review',revision=revision+1 WHERE account_id=%s",(account,))
                            db.execute("UPDATE bfit_training_candidate.consent SET enabled=false,revision=revision+1,epoch=epoch+1 WHERE account_id=%s",(account,))
                            issuance_held(credential_insert,(sha("deleted-issuance"),account,SUBJECT,str(uuid4()),"ready",b"0"*12,b"1"*17))
                            issuance_held("UPDATE bfit_customer_state.credential SET generation=generation+1 WHERE ref=%s",(credential_refs[0],))
                            issuance_held("UPDATE bfit_customer_state.credential SET state='ready',nonce=%s,ciphertext=%s WHERE ref=%s",(b"0"*12,b"1"*17,credential_refs[1]))
                            assert credential_status()==["ready","pending","ready"]
                            assert purge(purge_args[:-1]+(False,))==HOLD
                            assert purge((str(uuid4()),*purge_args[1:]))==HOLD
                            assert purge((account,str(uuid4()),*purge_args[2:]))==HOLD
                            assert purge((account,SUBJECT,p["controlRevision"],*purge_args[3:]))==HOLD
                            assert purge_counts()==before_purge
                            assert retire(purge_args[:-1]+(False,))==HOLD
                            assert retire((str(uuid4()),*purge_args[1:]))==HOLD
                            assert retire((account,str(uuid4()),*purge_args[2:]))==HOLD
                            assert retire((account,SUBJECT,p["controlRevision"],*purge_args[3:]))==HOLD
                            assert credential_status()==["ready","pending","ready"]
                            assert current_read(rev,item["rootDigest"],item["manifestDigest"])==HOLD
                            db.execute("CREATE TRIGGER bfit_purge_fault BEFORE DELETE ON bfit_training_candidate.head FOR EACH ROW EXECUTE FUNCTION pg_temp.bfit_mixed_fault()")
                            try:
                                with db.transaction():
                                    db.execute("SET LOCAL ROLE bfit_reviewed_deletion_gateway")
                                    one(db,combined_stmt,purge_args)
                            except psycopg.errors.RaiseException:pass
                            else:raise AssertionError("purge fault unexpectedly committed")
                            try:
                                with db.transaction():
                                    db.execute("SET LOCAL ROLE bfit_deletion_job_gateway")
                                    one(db,job_stmt,job_args)
                            except psycopg.errors.RaiseException:pass
                            else:raise AssertionError("job purge fault unexpectedly committed")
                            assert job_count()==0
                            db.execute("DROP TRIGGER bfit_purge_fault ON bfit_training_candidate.head")
                            assert purge_counts()==before_purge
                            assert credential_status()==["ready","pending","ready"]
                            retire_expected={"status":"credentials-retired","providerRevoked":False,"releaseAdmission":False}
                            assert combined_delete(purge_args[:-1]+(False,))==HOLD
                            assert combined_delete((str(uuid4()),*purge_args[1:]))==HOLD
                            assert combined_delete((account,str(uuid4()),*purge_args[2:]))==HOLD
                            assert combined_delete((account,SUBJECT,p["controlRevision"],*purge_args[3:]))==HOLD
                            assert purge_counts()==before_purge and credential_status()==["ready","pending","ready"]
                            combined_expected={"status":"reviewed-database-deletion-complete","trainingDataPurged":True,"credentialsRetired":True,"identityRetained":True,"providerRevoked":False,"providerErasureComplete":False,"releaseAdmission":False}
                            assert job_delete(job_args[:-1]+(False,))==HOLD
                            assert job_delete(job_args[:-2]+("invalid",True))==HOLD
                            assert job_delete((job_id,str(uuid4()),*job_args[2:]))==HOLD
                            assert job_delete((job_id,account,str(uuid4()),*job_args[3:]))==HOLD
                            assert job_count()==0 and purge_counts()==before_purge
                            # A job insertion fault after purge must roll back both effects.
                            db.execute("CREATE TRIGGER bfit_job_fault BEFORE INSERT ON bfit_deletion_job.job FOR EACH ROW EXECUTE FUNCTION pg_temp.bfit_mixed_fault()")
                            try:
                                with db.transaction():
                                    db.execute("SET LOCAL ROLE bfit_deletion_job_gateway")
                                    one(db,job_stmt,job_args)
                            except psycopg.errors.RaiseException:pass
                            else:raise AssertionError("job insertion fault unexpectedly committed")
                            db.execute("DROP TRIGGER bfit_job_fault ON bfit_deletion_job.job")
                            assert job_count()==0 and purge_counts()==before_purge and credential_status()==["ready","pending","ready"]
                            job_expected={"status":"reviewed-deletion-job-committed","jobId":job_id,"databaseComplete":True,"providerErasureComplete":False,"releaseAdmission":False}
                            assert ticket_count()==3  # insertion fault also rolled back ticket retirement
                            assert job_delete()==job_expected
                            assert ticket_count()==1
                            assert one(db,"SELECT count(*)=1 AS result FROM bfit_customer_state.confirmation WHERE session_hash=%s",(sha(credential_refs[2]),))
                            assert job_delete()==job_expected
                            assert job_delete((str(uuid4()),*job_args[1:]))==HOLD
                            assert job_delete(job_args[:-2]+(sha("different review"),True))==HOLD
                            assert job_count()==1
                            assert one(db,"SELECT state='database-complete' AND verified_at IS NULL AND subject=%s AND account_id=%s AND review_digest=%s AS result FROM bfit_deletion_job.job WHERE job_id=%s",(SUBJECT,account,job_args[-2],job_id))
                            assert combined_delete()==combined_expected
                            assert combined_delete()==combined_expected
                            print("BFIT_REVIEWED_DELETION_JOB_SQL_PASS; atomic record and purge; insert and purge faults rollback; exact retry; changed binding denied; provider not verified")
                            assert purge_counts()==[0]*8
                            assert not one(db,"SELECT has_any_column_privilege('bfit_reviewed_deletion_gateway','bfit_account.identity','SELECT,UPDATE,REFERENCES') AS result")
                            assert not one(db,"SELECT has_any_column_privilege('bfit_reviewed_deletion_gateway','bfit_customer_state.credential','SELECT,UPDATE,REFERENCES') AS result")
                            print("BFIT_REVIEWED_DELETION_GATEWAY_SQL_PASS; exact dormant gateway; atomic purge and retirement; no direct table or sub-operation access")
                            print("BFIT_REVIEWED_DELETION_ATOMIC_SQL_PASS; single restricted operation; no direct sub-operation grants; fault rollback; repeat and stale denial; no provider erasure")
                            assert retire()==retire_expected
                            assert credential_status()==["retired","retired","ready"]
                            assert one(db,"SELECT count(*)=2 AS result FROM bfit_customer_state.credential WHERE account=%s AND state='retired' AND nonce IS NULL AND ciphertext IS NULL",(account,))
                            db.execute("SET LOCAL ROLE bfit_customer_state_gateway")
                            try:
                                assert db.execute("UPDATE bfit_customer_state.credential SET state='ready',nonce=%s,ciphertext=%s WHERE ref=%s",(b"0"*12,b"1"*17,credential_refs[0])).rowcount==0
                            finally:db.execute("RESET ROLE")
                            assert credential_status()==["retired","retired","ready"]
                            issuance_held(credential_insert,(sha("post-purge-issuance"),account,SUBJECT,str(uuid4()),"ready",b"0"*12,b"1"*17))
                            print("BFIT_CREDENTIAL_ISSUANCE_FENCE_SQL_PASS; active issuance and refresh; mismatched and unknown identity; deletion-review and post-purge issuance held")
                            print("BFIT_DELETION_CREDENTIAL_RETIRE_SQL_PASS; ready and pending scrubbed; unrelated retained; rollback; repeat and resurrection denial; provider not revoked")
                            purge_expected={"status":"training-data-purged","identityRetained":True,"providerErasureComplete":False,"releaseAdmission":False}
                            assert purge()==purge_expected and purge_counts()==[0]*8
                            assert purge()==purge_expected and purge_counts()==[0]*8
                            assert publish_metadata(metadata_args)==HOLD
                            assert mutate(ma)==HOLD
                            assert current_read(rev,item["rootDigest"],item["manifestDigest"])==HOLD
                            assert history_page()==HOLD
                            assert discover_export()==HOLD
                            print("BFIT_PARTITION_EXPORT_CONTEXT_SQL_PASS; server-discovered head and identity; paused access; foreign, missing session and deletion denial")
                            assert one(db,"SELECT lifecycle='deletion-review' AS result FROM bfit_account.identity WHERE account_id=%s",(account,))
                            assert one(db,"SELECT NOT enabled AS result FROM bfit_training_candidate.consent WHERE account_id=%s",(account,))
                            print("BFIT_PARTITION_PURGE_SQL_PASS; eight tables; private role; stale and foreign denial; fault rollback; repeat and stale-sync hold; synthetic only")
                            db.execute((ROOT/"customer-reviewed-deletion-worker-candidate.sql").read_text())
                            worker_read_sig="bfit_account.customer_read_reviewed_deletion_job(uuid)"
                            worker_verify_sig="bfit_account.customer_record_verified_revocation(uuid,uuid,uuid,bigint,bigint,bigint,text,boolean)"
                            worker_role="bfit_deletion_worker_gateway"
                            for sig in (worker_read_sig,worker_verify_sig):
                                assert one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",(worker_role,sig))
                                for role in ("anon","authenticated","service_role","authenticator","bfit_reviewed_deletion_gateway","bfit_deletion_job_gateway","bfit_customer_control_gateway","bfit_customer_state_gateway","bfit_customer_history_gateway","bfit_partition_write_gateway"):
                                    assert not one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",(role,sig))
                            for sig in (combined_sig,job_sig,purge_sig,retire_sig):
                                assert not one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",(worker_role,sig))
                            assert not one(db,"SELECT has_table_privilege(%s,'bfit_deletion_job.job','SELECT,INSERT,UPDATE,DELETE') AS result",(worker_role,))
                            assert not one(db,"SELECT has_any_column_privilege(%s,'bfit_deletion_job.job','SELECT,UPDATE,REFERENCES') AS result",(worker_role,))
                            def worker_call(stmt,params):
                                db.execute("SET LOCAL ROLE "+worker_role)
                                try:return one(db,stmt,params)
                                finally:db.execute("RESET ROLE")
                            worker_read="SELECT bfit_account.customer_read_reviewed_deletion_job(%s::uuid) AS result"
                            worker_verify="SELECT bfit_account.customer_record_verified_revocation(%s::uuid,%s::uuid,%s::uuid,%s,%s,%s,%s,%s) AS result"
                            # Simulate absent customer session; the worker uses its
                            # own private role and committed review binding.
                            db.execute("SELECT set_config('request.jwt.claims','',true)")
                            worker_expected=dict(jobId=job_id,account=account,subject=SUBJECT,identityRevision=job_args[3],consentRevision=job_args[4],epoch=job_args[5],reviewDigest=job_args[6],state="database-complete")
                            assert worker_call(worker_read,(job_id,))==worker_expected
                            assert worker_call(worker_read,(str(uuid4()),)) is None
                            for bad in (job_args[:-1]+(False,), (str(uuid4()),*job_args[1:]), (job_id,str(uuid4()),*job_args[2:]), (job_id,account,str(uuid4()),*job_args[3:]), job_args[:3]+(job_args[3]+1,)+job_args[4:], job_args[:4]+(job_args[4]+1,)+job_args[5:],job_args[:5]+(job_args[5]+1,)+job_args[6:],job_args[:-2]+(sha("changed worker review"),True)):
                                assert worker_call(worker_verify,bad) is False
                            assert worker_call(worker_read,(job_id,))==worker_expected
                            class WorkerRollback(Exception):pass
                            try:
                                with db.transaction():
                                    assert worker_call(worker_verify,job_args) is True
                                    raise WorkerRollback()
                            except WorkerRollback:pass
                            assert worker_call(worker_read,(job_id,))==worker_expected
                            assert worker_call(worker_verify,job_args) is True
                            first_verified=one(db,"SELECT verified_at AS result FROM bfit_deletion_job.job WHERE job_id=%s",(job_id,))
                            assert first_verified is not None
                            assert worker_call(worker_verify,job_args) is True
                            assert one(db,"SELECT verified_at AS result FROM bfit_deletion_job.job WHERE job_id=%s",(job_id,))==first_verified
                            assert worker_call(worker_read,(job_id,))==dict(worker_expected,state="revocation-verified")
                            assert one(db,"SELECT coalesce(current_setting('bfit.deletion_worker_job',true),'')='' AS result")
                            set_claims(db,claims(db))
                            print("BFIT_DELETION_WORKER_SQL_PASS; exact private role; eight denials; no customer session; rollback; immutable verified timestamp; synthetic provider proof only")



                            print("BFIT_PARTITION_MUTATION_SQL_PASS; actual add, native cross-month edit/delete; immutable pages; exact history; duplicate, stale and fault rollback; isolated only")
                            raise CutoverRollback()
                    except CutoverRollback:pass
                    assert read_shadow()["raw"]==parts[0]["manifestRaw"]
                    assert one(db,"SELECT generation=0 AND revision=1 AS result FROM bfit_training_candidate.head WHERE account_id=%s",(account,))
                    print("BFIT_INITIAL_PARTITION_CUTOVER_SQL_PASS; atomic generation fence; exact root/manifest; legacy writers held; fault and savepoint rollback")
                    assert lookup_shadow("missing")==HOLD
                    assert read_shadow(who=str(uuid4()))==HOLD
                    assert read_shadow(ordinal=4096)==HOLD
                    assert one(db,"SELECT digest AS result FROM bfit_training_candidate.head WHERE account_id=%s",(account,))==p["digest"]
                    assert compact_page()==HOLD
                    assert compact_read()==HOLD
                    assert compact_write(compact_args[:-2]+(True,False))==HOLD
                    assert compact_write(compact_args[:11]+("{}",True,True))==HOLD
                    assert compact_write(compact_args[:5]+(2,)+compact_args[6:])==HOLD
                    assert compact_write()=={"status":"committed","revision":2,"digest":nxt["digest"],"releaseAdmission":False}
                    assert compact_write()["status"]=="replay-noop"
                    assert compact_write((account,str(uuid4()),*compact_args[2:]))==HOLD
                    assert append()==HOLD
                    event=one(db,"SELECT body AS result FROM bfit_training_candidate.event WHERE account_id=%s AND revision=2",(account,))
                    assert event==delta and "newRaw" not in event
                    assert lookup_shadow(first_id)==HOLD
                    assert read_shadow()==HOLD
                    assert publish_shadow()==HOLD
                    assert publish_shadow(shadow_args(2,nxt["digest"],nxt["raw"],parts[1]))=={"status":"shadow-published","revision":2,"manifestDigest":parts[1]["manifestDigest"],"releaseAdmission":False}
                    assert read_shadow(2,nxt["digest"],parts[1])["raw"]==parts[1]["manifestRaw"]
                    for i,(digest_value,body_value) in enumerate(parts[1]["pages"]):
                        assert read_shadow(2,nxt["digest"],parts[1],i)=={"status":"partition-page-ready","ordinal":i,"digest":digest_value,"raw":body_value,"releaseAdmission":False}
                    check_index(parts[1],2,nxt["digest"])
                    print("BFIT_PARTITION_ENTRY_INDEX_PASS; exact stable ID lookups; missing, stale and foreign holds; rollback-only")
                    assert one(db,"SELECT count(*)=2 AS result FROM bfit_training_candidate.partition_manifest WHERE account_id=%s",(account,))
                    unique_pages=len(set(d for part in parts for d,_ in part["pages"]))
                    assert one(db,"SELECT count(*)=%s AS result FROM bfit_training_candidate.partition_page WHERE account_id=%s",(unique_pages,account))
                    assert one(db,"SELECT digest AS result FROM bfit_training_candidate.head WHERE account_id=%s",(account,))==nxt["digest"]
                    print("BFIT_PARTITION_SHADOW_SQL_PASS; exact browser manifests; indexed page readback; fault rollback; stale head denied; no second authority")

                    page=compact_page()
                    assert page["status"]=="compact-event-page-ready" and page["revision"]==2 and page["digest"]==nxt["digest"]
                    assert page["after"]==1 and page["nextAfter"]==2 and page["complete"] is True
                    assert len(page["events"])==1 and page["events"][0]["body"]==delta
                    assert compact_page(after=2)["events"]==[]
                    for invalid in [compact_page(after=0),compact_page(after=3),compact_page(limit=33),compact_page(digest="0"*64),compact_page(who=str(uuid4()))]:
                        assert invalid==HOLD
                    print("BFIT_COMPACT_SQL_PAGE_PASS; snapshot-bound historical page; cursor, account and digest denials")

                    assert recurring_read("snapshot")==HOLD
                    assert compact_read(2,"0"*64)==HOLD
                    packet=compact_read()
                    result=subprocess.run(["node",str(ROOT/"check-customer-compact-sql-tail.fixture.mjs")],input=raw(dict(packet=packet,trustedCheckpoint=dict(subject=SUBJECT,revision=1,digest=p["digest"]),trustedHead=dict(subject=SUBJECT,revision=2,digest=nxt["digest"]))),text=True,capture_output=True,timeout=15)
                    assert result.returncode==0,"independent compact SQL tail review failed"
                    assert "BFIT_COMPACT_SQL_TAIL_REPLAY_PASS;" in result.stdout
                    print(result.stdout.strip())
                    def compact_receipt(a):
                        db.execute("SET LOCAL ROLE bfit_customer_receipt_gateway")
                        try:return one(db,"SELECT bfit_account.customer_compact_diary_receipt(%s::uuid,%s::uuid,%s,%s,%s,%s) AS result",a)
                        finally:db.execute("RESET ROLE")
                    first_receipt=(account,inc[1],1,p["digest"],nxt["digest"],nxt["sourceDigest"])
                    assert compact_receipt(first_receipt)=={"status":"receipt-verified","revision":2,"digest":nxt["digest"],"releaseAdmission":False}
                    assert compact_receipt(first_receipt[:-1]+("0"*64,))==HOLD
                    generated=subprocess.run(["node",str(ROOT/"check-customer-compact-chain.fixture.mjs"),"generate"],input=raw(dict(subject=SUBJECT,raw=nxt["raw"])),text=True,capture_output=True,timeout=60)
                    assert generated.returncode==0,"fictional checkpoint generation failed"
                    chain=json.loads(generated.stdout)
                    assert len(chain)==128
                    checkpoint_digest=None
                    for item in chain:
                        d=item["delta"]
                        req=str(uuid4())
                        argv=(account,req,p["controlRevision"],p["consentGeneration"],p["sessionEpoch"],d["revision"]-1,d["baseDigest"],item["priorRaw"],item["nextRaw"],d["sourceDigest"],d["nextDigest"],d["entryRaw"],True,True)
                        assert compact_write(argv)=={"status":"committed","revision":d["revision"],"digest":d["nextDigest"],"releaseAdmission":False}
                        if d["revision"]==129:
                            checkpoint_digest=d["nextDigest"]
                            boundary=compact_read(129,checkpoint_digest)
                            assert boundary["checkpoint"]["revision"]==129 and boundary["tail"]==[]
                    assert checkpoint_digest is not None
                    assert d["revision"]==130
                    latest=d["nextDigest"]
                    assert compact_receipt(first_receipt)==HOLD
                    last_receipt=(account,req,129,d["baseDigest"],latest,d["sourceDigest"])
                    assert compact_receipt(last_receipt)=={"status":"receipt-verified","revision":130,"digest":latest,"releaseAdmission":False}
                    pages=[];cursor=1
                    while cursor<130:
                        page=compact_page(130,latest,cursor,32)
                        assert page["status"]=="compact-event-page-ready" and page["nextAfter"]>cursor
                        cursor=page["nextAfter"];pages.append(page)
                    assert len(pages)==5 and pages[-1]["complete"] is True
                    assert compact_page()==HOLD
                    packet=compact_read(130,latest)
                    assert packet["checkpoint"]["revision"]==129 and len(packet["tail"])==1
                    verify=subprocess.run(["node",str(ROOT/"check-customer-compact-chain.fixture.mjs"),"verify"],input=raw(dict(subject=SUBJECT,initialRaw=p["raw"],trustedInitialDigest=p["digest"],trustedHead=dict(subject=SUBJECT,revision=130,digest=latest),trustedCheckpoint=dict(subject=SUBJECT,revision=129,digest=checkpoint_digest),pages=pages,packet=packet)),text=True,capture_output=True,timeout=60)
                    assert verify.returncode==0,"checkpoint and complete paginated chain review failed"
                    assert "BFIT_COMPACT_SQL_CHECKPOINT_EXPORT_PASS;" in verify.stdout
                    print(verify.stdout.strip())
                    db.execute("UPDATE bfit_account.customer_release_gate SET enabled=false")
                    assert compact_receipt(last_receipt)==HOLD
                    assert compact_read(130,latest)==HOLD and compact_write()==HOLD and compact_page(130,latest)==HOLD
                    raise CompactRollback()
            except CompactRollback:pass
            assert one(db,"SELECT count(*)=0 AS result FROM bfit_training_candidate.event WHERE account_id=%s",(account,))
            assert one(db,"SELECT digest AS result FROM bfit_training_candidate.head WHERE account_id=%s",(account,))==p["digest"]
            print("BFIT_COMPACT_SQL_WRITE_PASS; exact actual browser delta; duplicate, stale and legacy denial; savepoint rollback only")
            assert append(inc[:-2]+(True,False))==HOLD
            assert append(inc[:5]+(2,)+inc[6:])==HOLD
            assert append(inc[:10]+("0"*64,True,True))==HOLD
            assert one(db,"SELECT count(*)=0 AS result FROM bfit_training_candidate.event WHERE account_id=%s",(account,))
            assert append()=={"status":"committed","revision":2,"digest":nxt["digest"],"releaseAdmission":False}
            assert append()["status"]=="replay-noop"
            assert append((inc[0],str(uuid4()),*inc[2:]))==HOLD
            event=one(db,"SELECT body AS result FROM bfit_training_candidate.event WHERE account_id=%s AND revision=2",(account,))
            assert event["domain"]=="customer-mixed-diary-addition-v1" and event["key"]==food[0][0]
            assert event["oldBlobDigest"]==sha(food[0][1]) and event["newBlobDigest"]==sha(dict(nr)[food[0][0]])
            assert event["newRaw"]==dict(nr)[food[0][0]] and event["sourceDigest"]==nxt["sourceDigest"]
            assert one(db,"SELECT digest AS result FROM bfit_training_candidate.head WHERE account_id=%s",(account,))==nxt["digest"]
            assert recurring_read("receipt")=={"status":"receipt-verified","revision":2,"digest":nxt["digest"],"releaseAdmission":False}
            assert recurring_read("head")=={"status":"head-verified","revision":2,"generation":0,"digest":nxt["digest"],"releaseAdmission":False}
            assert recurring_read("receipt",(account,inc[1],1,p["digest"],nxt["digest"],"0"*64))==HOLD
            assert recurring_read("receipt",(str(uuid4()),inc[1],1,p["digest"],nxt["digest"],nxt["sourceDigest"]))==HOLD
            assert recurring_read("snapshot",(account,1,p["digest"]))==HOLD
            assert recurring_read("snapshot",(account,2,"0"*64))==HOLD
            packet=recurring_read("snapshot")
            result=subprocess.run(["node",str(ROOT/"check-customer-mixed-history.fixture.mjs")],input=raw(dict(subject=SUBJECT,packet=packet,trustedRevision=2,trustedDigest=nxt["digest"],trustedInitialDigest=p["digest"],trustedSourceDigest=p["sourceDigest"],trustedRequest=args[1])),text=True,capture_output=True,timeout=15)
            assert result.returncode==0,"independent recurring mixed history review failed"
            assert "BFIT_CURRENT_MIXED_RECURRING_HISTORY_PASS;" in result.stdout
            print(result.stdout.strip())
            # Initial-only readers intentionally hold after recurring change.
            assert receipt()==HOLD and history()==HOLD and history("snapshot")==HOLD
            print("BFIT_CURRENT_MIXED_DIARY_SQL_PASS; exact native replay; revision conflict and duplicate denial; rollback only; hosted=false")
            family=p["family"];fr=json.loads(family["raw"])
            assert sha(family["raw"])==family["digest"]
            assert {k:v for k,v in fr if k!=family["key"]}==dict(nr)
            assert family["key"] not in dict(nr)
            add=(account,str(uuid4()),p["controlRevision"],p["consentGeneration"],p["sessionEpoch"],2,nxt["digest"],nxt["raw"],family["raw"],family["sourceDigest"],family["digest"],True,True)
            family_stmt="SELECT bfit_account.customer_add_reviewed_mixed_family(%s::uuid,%s::uuid,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) AS result"
            def add_family(a=add):
                db.execute("SET LOCAL ROLE bfit_customer_native_write_gateway")
                try:return one(db,family_stmt,a)
                finally:db.execute("RESET ROLE")
            assert add_family(add[:-2]+(False,True))==HOLD
            assert add_family(add[:5]+(1,)+add[6:])==HOLD
            assert add_family((add[0],inc[1],*add[2:]))==HOLD
            # Oversized existing history is simulated within a rolled-back
            # savepoint. The write must hold, not trim or change its head.
            class CapacityRollback(Exception):pass
            try:
                with db.transaction():
                    db.execute("UPDATE bfit_training_candidate.anchor SET body=body||jsonb_build_object('fixturePadding',repeat('x',8388608)) WHERE account_id=%s AND revision=1",(account,))
                    assert add_family()==HOLD
                    assert one(db,"SELECT count(*)=1 AS result FROM bfit_training_candidate.event WHERE account_id=%s",(account,))
                    assert one(db,"SELECT digest AS result FROM bfit_training_candidate.head WHERE account_id=%s",(account,))==nxt["digest"]
                    raise CapacityRollback()
            except CapacityRollback:pass
            assert add_family()=={"status":"committed","revision":3,"digest":family["digest"],"releaseAdmission":False}
            assert add_family()["status"]=="replay-noop"
            assert add_family((add[0],str(uuid4()),*add[2:]))==HOLD
            assert recurring_read("receipt")==HOLD
            packet=recurring_read("snapshot",(account,3,family["digest"]))
            result=subprocess.run(["node",str(ROOT/"check-customer-mixed-history.fixture.mjs")],input=raw(dict(subject=SUBJECT,packet=packet,trustedRevision=3,trustedDigest=family["digest"],trustedInitialDigest=p["digest"],trustedSourceDigest=p["sourceDigest"],trustedRequest=args[1])),text=True,capture_output=True,timeout=15)
            assert result.returncode==0,"independent mixed family history review failed"
            assert "BFIT_CURRENT_MIXED_RECURRING_HISTORY_PASS;" in result.stdout
            print("BFIT_CURRENT_MIXED_FAMILY_SQL_PASS; diary preserved; shared intent conflict; history cap hold; independent chain readback; rollback only")
            db.execute("UPDATE bfit_account.customer_release_gate SET enabled=false")
            assert append()==HOLD
            assert add_family()==HOLD
            for name in ("receipt","head","snapshot"):assert recurring_read(name)==HOLD
            assert call()==HOLD;assert receipt()==HOLD
            assert history()==HOLD and history("snapshot")==HOLD
            raise Rollback()
    except Rollback:pass
    assert one(db,"SELECT NOT enabled AS result FROM bfit_account.customer_release_gate WHERE singleton")
    assert one(db,"SELECT count(*)=0 AS result FROM bfit_training_candidate.head WHERE account_id=%s",(account,))
    assert one(db,"SELECT to_regprocedure(%s) IS NULL AS result",(SIG,))
    for name in (RECEIPT,HEAD,SNAP,INCREMENT,RECUR_HEAD,RECUR_SNAP,RECUR_RECEIPT,FAMILY_RECEIPT,WORKOUT_RECEIPT,WORKOUT,FAMILY,CAPACITY):
        assert one(db,"SELECT to_regprocedure(%s) IS NULL AS result",(name,))
    print("BFIT_CURRENT_MIXED_INITIAL_SQL_PASS; exact browser source; atomic receipt rollback; exact read-only receipt recovery; replay; old reader isolation; rollback only; hosted=false")
def connected(db):
    """Disposable service only. Never target a configured provider."""
    import secrets,shutil,subprocess,threading
    from concurrent.futures import ThreadPoolExecutor
    from psycopg import sql
    guard()
    assert os.environ["GITHUB_ACTIONS"]=="true" and os.environ["BFIT_DIRECT_EDGE_SERVICE_RUNTIME"]=="deno"
    assert one(db,"SELECT current_database()='bfit_synthetic' AND session_user='bfit_fixture' AS result")
    packet,job_stmt,job_args=check(db,stage=True)
    account=packet["account"]
    names={"control":"bfit_lane_fixture_control","history":"bfit_lane_fixture_history","state":"bfit_customer_state_login"}
    passwords={lane:secrets.token_hex(32) for lane in names}
    temp=Path(os.environ["RUNNER_TEMP"])
    script=temp/"bfit-native-service-source/technical/provider-sandbox/check-deno-edge-service.fixture.mjs"
    env={k:os.environ[k] for k in ("CI","RUNNER_TEMP","DENO_DIR","BFIT_CUSTOMER_SUBSET_SQL","BFIT_SERVER_NATIVE_REVIEW","BFIT_CUSTOMER_SUBSET_SOURCE")}
    env.update(NO_COLOR="1",TZ="UTC")
    command=[shutil.which("deno"),"run","--no-prompt","--cached-only","--lock="+str(script.with_name("customer-deno-service.lock")),"--frozen","--allow-env","--allow-read="+str(temp),"--allow-write="+str(temp),"--allow-net=bfit-db-fixture.test:5432",str(script)]
    assert os.environ.get("BFIT_BROWSER_RECEIPT_LIVE_FIXTURE")=="1"
    node=shutil.which("node")
    assert node and Path(node).is_absolute()
    def download(c):
        # Two isolated cold processes must not contend over the same Deno cache.
        # Use the exact frozen artifacts already verified by the first pass.
        import tempfile
        with tempfile.TemporaryDirectory(dir=temp) as isolated:
            cache=shutil.copytree(env["DENO_DIR"],Path(isolated)/"cache")
            cmd=list(command)
            assert cmd[-2]=="--allow-net=bfit-db-fixture.test:5432"
            cmd[-2]+=",127.0.0.1"
            cmd.insert(-1,"--allow-run="+node)
            extra=dict(BFIT_BROWSER_RECEIPT_LIVE_FIXTURE="1",BFIT_BROWSER_NODE=node,BFIT_BROWSER_HOME=os.environ["HOME"],
                BFIT_BROWSER_SCRIPT=str(ROOT/"check-customer-browser-live-recovery.fixture.mjs"))
            fixture=dict(packet,portion="100" if c["session_id"]==primary else "125")
            result=subprocess.run(cmd,input=raw(dict(packet=fixture,claims=c,passwords=passwords)).encode(),
                capture_output=True,timeout=220,env={**env,**extra,"DENO_DIR":str(cache)},cwd=script.parent)
        if result.returncode:
            import re
            lines=re.findall(rb"check-deno-edge-service[.]fixture[.]mjs:(\d+):",result.stderr)
            stages=re.findall(rb"fixture-stage=(start|signin|populated|issued|received|replayed|history|archive|guest|saved|account|returned|status-ok|bytes|digest-ok|rendered|cleared)",result.stderr)
            categories=[name for name in ("AssertionError","NotCapable","PermissionDenied","TypeError","SyntaxError","Timeout","Uncaught","Busy","InvalidData","BrokenPipe","UnexpectedEof","NotFound","BadResource","Permission denied","Requires write access") if name.encode() in result.stderr]
            raise AssertionError(("Populated Deno",result.returncode,stages[-3:],lines[:4],categories))
        assert b"BFIT_POPULATED_RUNTIME_PASS;" in result.stdout
        assert b"BFIT_CONNECTED_ACCOUNT_BROWSER_PASS;" in result.stdout
        print("BFIT_CONNECTED_ACCOUNT_BROWSER_PASS; offline guest workout and food, account navigation, exact authenticated archive and guest readback")
    try:
        # SESSION already owns the deliberate retirement sentinel. Never reuse
        # that credential or relax the unique subject/session constraint.
        primary,second=str(uuid4()),str(uuid4())
        with db.transaction():
            for sid in (primary,second):
                db.execute("INSERT INTO auth.sessions VALUES (%s,%s,NULL)",(sid,SUBJECT))
            for k,name in names.items():
                db.execute(sql.SQL("ALTER ROLE {} PASSWORD {}").format(sql.Identifier(name),sql.Literal(passwords[k])))
            db.execute("UPDATE bfit_account.customer_release_gate SET enabled=true")
        first=dict(claims(db),session_id=primary)
        with ThreadPoolExecutor(max_workers=2) as pool:
            list(pool.map(download,[first,dict(first,session_id=second)]))
        assert one(db,"SELECT count(*)=2 AS result FROM bfit_customer_state.credential WHERE account=%s AND session IN (%s,%s) AND issued_at>1 AND state='ready' AND generation=0",(account,primary,second))
        assert one(db,"SELECT count(*)=2 AS result FROM bfit_customer_state.confirmation t JOIN bfit_customer_state.credential c ON t.session_hash=encode(sha256(convert_to(c.ref,'UTF8')),'hex') WHERE c.account=%s AND c.session IN (%s,%s)",(account,primary,second))
        assert one(db,"SELECT count(*)=1 AND max(revision)=%s AS result FROM bfit_training_candidate.head WHERE account_id=%s",(packet["revision"],account))
        print("BFIT_TWO_PROFILE_ACCOUNT_READ_PASS; independent profiles and sessions, distinct offline guest input preserved, identical authenticated account archive")
        print("BFIT_CONNECTED_EXPORT_PASS; two independent sessions, same exact mixed archive, TLS, no writes or replay")
        with db.transaction():
            set_claims(db,claims(db))
            db.execute("UPDATE bfit_account.identity SET lifecycle='deletion-review',revision=revision+1 WHERE account_id=%s",(account,))
            db.execute("UPDATE bfit_training_candidate.consent SET enabled=false,revision=revision+1,epoch=epoch+1 WHERE account_id=%s",(account,))
            db.execute("SET LOCAL ROLE bfit_deletion_job_gateway")
            assert one(db,job_stmt,job_args)["status"]=="reviewed-deletion-job-committed"
        assert one(db,"SELECT count(*)>=4 AND bool_and(state='retired' AND nonce IS NULL AND ciphertext IS NULL) AS result FROM bfit_customer_state.credential WHERE account=%s",(account,))
        assert one(db,"SELECT count(*)=0 AS result FROM bfit_training_candidate.head WHERE account_id=%s",(account,))
        assert one(db,"SELECT count(*)=0 AS result FROM bfit_customer_state.confirmation t JOIN bfit_customer_state.credential c ON t.session_hash=encode(sha256(convert_to(c.ref,'UTF8')),'hex') WHERE c.account=%s",(account,))
        assert one(db,"SELECT count(*)=1 AS result FROM bfit_customer_state.confirmation WHERE session_hash=%s",(sha(sha("deletion-fixture-2")),))
        print("BFIT_CONFIRMATION_RETIRE_PASS; both outstanding grants removed, unrelated grant preserved")
        barrier=threading.Barrier(2,timeout=10)
        def verify(_):
            with connect() as worker,worker.transaction():
                worker.execute("SET LOCAL lock_timeout='5s'")
                worker.execute("SET LOCAL ROLE bfit_deletion_worker_gateway")
                pid=one(worker,"SELECT pg_backend_pid() AS result")
                job=one(worker,"SELECT bfit_account.customer_read_reviewed_deletion_job(%s::uuid) AS result",(job_args[0],))
                assert job["state"]=="database-complete" and job["account"]==account
                barrier.wait()
                # Synthetic provider proof only. Check both workers at the durable transition.
                assert one(worker,"SELECT bfit_account.customer_record_verified_revocation(%s::uuid,%s::uuid,%s::uuid,%s,%s,%s,%s,%s) AS result",job_args)
                return pid
        with ThreadPoolExecutor(max_workers=2) as pool:
            assert len(set(pool.map(verify,range(2))))==2
        assert one(db,"SELECT count(*)=1 AND bool_and(state='revocation-verified' AND verified_at IS NOT NULL) AS result FROM bfit_deletion_job.job WHERE job_id=%s",(job_args[0],))
        print("BFIT_CONNECTED_RETIRE_PASS; both sessions scrubbed, independent PostgreSQL worker processes, one durable job, synthetic revocation only")
    finally:
        db.execute("UPDATE bfit_account.customer_release_gate SET enabled=false")
        for name in names.values():
            db.execute(sql.SQL("ALTER ROLE {} NOLOGIN PASSWORD NULL").format(sql.Identifier(name)))
        assert one(db,"SELECT NOT enabled AS result FROM bfit_account.customer_release_gate WHERE singleton")

def qualify_connected_initial_readback(db,p,initial,sid,follow=None):
    """Link the verified fictional payload through the isolated authenticated runtime."""
    import secrets,shutil,subprocess
    from psycopg import sql
    guard()
    assert os.environ.get("GITHUB_ACTIONS")=="true"
    assert os.environ.get("BFIT_DIRECT_EDGE_SERVICE_RUNTIME")=="deno"
    assert one(db,"SELECT current_database()='bfit_synthetic' AND session_user='bfit_fixture' AS result")
    account=p["account"]
    if follow:
        family=follow["label"]=="family"
        workout=follow["label"]=="workout"
        base=4 if workout else 3 if family else 2
        assert one(db,"SELECT revision=%s AND generation=0 AND digest=%s AS result FROM bfit_training_candidate.head WHERE account_id=%s",(base,follow["baseDigest"],account))
        assert sha(follow["priorRaw"])==follow["baseDigest"] and sha(follow["nextRaw"])==follow["nextDigest"]
    else:
        assert one(db,"SELECT count(*)=0 AS result FROM bfit_training_candidate.head WHERE account_id=%s",(account,))
    assert sha(p["reviewSource"])==p["sourceDigest"]
    names={"writer":"bfit_lane_fixture_writer","control":"bfit_lane_fixture_control","receipt":"bfit_lane_fixture_receipt","history":"bfit_lane_fixture_history","state":"bfit_customer_state_login"}
    passwords={lane:secrets.token_hex(32) for lane in names}
    temp=Path(os.environ["RUNNER_TEMP"])
    # The standalone concurrent-diary job already fetched the sealed guest
    # package. Assemble the exact existing private overlay, not a fake page.
    package=temp/"bfit-private-connected"
    if not follow:
        result=subprocess.run([sys.executable,str(ROOT.parent/"ux-launch-audit/package_reviewed_presentation.py"),str(package),"--connected"],capture_output=True,timeout=60,cwd=ROOT.parent.parent)
        assert result.returncode==0 and b"BFIT_PRIVATE_CONNECTED_ACCOUNT_PACKAGE_PASS " in result.stdout
    assert (package/"private-overlay/bfit/app/app/account.html").is_file()
    script=temp/"bfit-native-service-source/technical/provider-sandbox/check-deno-edge-service.fixture.mjs"
    env={k:os.environ[k] for k in ("CI","RUNNER_TEMP","DENO_DIR","BFIT_CUSTOMER_SUBSET_SQL","BFIT_SERVER_NATIVE_REVIEW","BFIT_CUSTOMER_SUBSET_SOURCE")}
    env.update(NO_COLOR="1",TZ="UTC")
    command=[shutil.which("deno"),"run","--no-prompt","--cached-only","--lock="+str(script.with_name("customer-deno-service.lock")),"--frozen","--allow-env","--allow-read="+str(temp),"--allow-net=bfit-db-fixture.test:5432",str(script)]
    node=shutil.which("node")
    assert node and Path(node).is_absolute()
    assert command[-2]=="--allow-net=bfit-db-fixture.test:5432"
    command[-2]+=",127.0.0.1"
    command.insert(-1,"--allow-run="+node)
    env.update(BFIT_BROWSER_RECEIPT_LIVE_FIXTURE="1",BFIT_BROWSER_NODE=node,
               BFIT_BROWSER_HOME=os.environ["HOME"],BFIT_BROWSER_SCRIPT=str(ROOT/"check-customer-browser-live-recovery.fixture.mjs"))
    # Supply the authenticated account base, never the reviewed candidate.
    # Expected request/digests below are assertions for the relay only.
    if follow:
        with db.transaction():
            set_claims(db,dict(claims(db),session_id=sid))
            db.execute("SET LOCAL ROLE bfit_customer_history_gateway")
            head_sql="SELECT bfit_account.customer_mixed_recurring_history_head(%s::uuid) AS result"
            current=one(db,head_sql,(account,))
            assert current==dict(status="head-verified",revision=base,generation=0,digest=follow["baseDigest"],releaseAdmission=False)
            snapshot=one(db,"SELECT bfit_account.customer_mixed_recurring_history_snapshot(%s::uuid,%s,%s) AS result",(account,base,current["digest"]))
            assert one(db,head_sql,(account,))==current
            db.execute("RESET ROLE")
            destination=dict(subject=SUBJECT,account=account,revision=base,digest=current["digest"],snapshot=snapshot)
    else:
        for table in ("head","initial_receipt","anchor","event"):
            assert one(db,"SELECT count(*)=0 AS result FROM bfit_training_candidate."+table+" WHERE account_id=%s",(account,))
        destination=dict(subject=SUBJECT,account=account,verified=True,fresh=True,history="verified-empty",revision=0,rows=[])
    packet=dict(populated=True,mixedInitialOnly=True,account=account,destination=destination,serverTime=(follow or {}).get("serverTime",p["serverTime"]),
                reviewBinding={k:p["reviewBinding"][k] for k in ("controlRevision","sessionEpoch","consentGeneration","sourceRevision")},initialIntent=dict(operation="mixed-initial-receipt",account=account,request=initial,sourceDigest=p["sourceDigest"],nextDigest=p["digest"]))
    if follow:
        packet.update(follow={k:follow[k] for k in ("sourceRevision","label")},diaryIntent=dict(operation="mixed-workout-receipt" if workout else "mixed-family-receipt" if family else "mixed-diary-receipt",account=account,request=str(uuid4()),baseRevision=base,baseDigest=follow["baseDigest"],sourceDigest=follow["sourceDigest"],nextDigest=follow["nextDigest"]))
    if follow and follow.get("reconcile"):
        packet["reconcile"]=True
        packet["otherSession"]=str(uuid4())
        db.execute("INSERT INTO auth.sessions VALUES (%s,%s,NULL)",(packet["otherSession"],SUBJECT))
    if follow and workout:
        packet["pullSession"]=str(uuid4())
        packet["primaryPullSession"]=str(uuid4())
        packet["combinedBrowserSession"]=str(uuid4())
        packet["auditSession"]=str(uuid4())
        packet["pausedExportSession"]=str(uuid4())
        packet["journalSessions"]=[str(uuid4()) for _ in range(4)]
        # Load only the unchanged manifest-pinned advanced runtime. Verify the
        # Git blobs again in this same disposable account job before import.
        manifest_bytes=(ROOT.parent/"backend/advanced-workout-runtime-manifest.json").read_bytes()
        assert hashlib.sha1(b"blob "+str(len(manifest_bytes)).encode()+b"\0"+manifest_bytes).hexdigest()=="8da03489a92acadfdccba0e92f104719237e4f6d"
        manifest=json.loads(manifest_bytes)
        assert manifest["sourceCommit"]=="35793e5feb085106e4875ae6acee93d96a650d5e" and manifest["productionAdmission"] is False
        pinned=temp/"bfit-verified-workspace"
        pinned.mkdir()
        for path,blob in manifest["files"].items():
            src=ROOT.parent.parent/path
            assert src.parent==ROOT.parent/"advanced-tracking" and not src.is_symlink()
            data=src.read_bytes()
            assert hashlib.sha1(b"blob "+str(len(data)).encode()+b"\0"+data).hexdigest()==blob
            if src.suffix==".mjs":(pinned/src.name).write_bytes(data)
        packet["expectedSessionDigest"]=sha(dict(json.loads(follow["nextRaw"]))["bfit-first-pushup-v1"])
        packet["offlineDigest"]=p["peerDiary"]["offlineDigest"]
        packet["primaryOfflineDigest"]=p["primaryOfflineDigest"]
        packet["peerCatchup"]=p["peerCatchup"]
        with db.transaction():
            for pull_sid in (packet["pullSession"],packet["primaryPullSession"],packet["combinedBrowserSession"],packet["auditSession"],packet["pausedExportSession"],*packet["journalSessions"]):
                db.execute("INSERT INTO auth.sessions VALUES (%s,%s,NULL)",(pull_sid,SUBJECT))
    try:
        with db.transaction():
            for k,name in names.items():
                db.execute(sql.SQL("ALTER ROLE {} LOGIN PASSWORD {}").format(sql.Identifier(name),sql.Literal(passwords[k])))
        try:
            result=subprocess.run(command,input=raw(dict(packet=packet,claims=dict(claims(db),session_id=sid),passwords=passwords)).encode(),capture_output=True,timeout=630 if "pullSession" in packet else 220,env=env,cwd=script.parent)
        except subprocess.TimeoutExpired as exc:
            import re
            raise AssertionError(("Mixed deadline",re.findall(rb"mixed-stage=([0-9]+)",exc.stderr or b""),re.findall(rb"BFIT_[A-Z_]+_PASS",exc.stdout or b"")[-4:])) from None
        if result.returncode:
            import re
            lines=re.findall(rb"check-deno-edge-service[.]fixture[.]mjs:(\d+):",result.stderr)
            raise AssertionError(("Mixed browser Deno",follow["label"] if follow else "initial",result.returncode,lines[:4],re.findall(rb"browser-line=(\d+)",result.stderr)[:3],re.findall(rb"mixed-stage=([0-9]+)",result.stderr),re.findall(rb"fixture-stage=(guest|account|rendered|saved|pull|received|applied)",result.stderr),re.findall(rb"fixture-nav-hold=(more|account-link|account-url|native-readback):(timeout|assertion|other)",result.stderr),re.findall(rb"combined-browser-hold=([1-5]):([1-5][0-9]{2})",result.stderr)))
        assert b"BFIT_FRESH_DEVICE_ADMISSION_PASS;" in result.stdout
        print("BFIT_FRESH_DEVICE_ADMISSION_PASS; independently derived account change from device submission",follow["label"] if follow else "initial")
        assert b"BFIT_LIVE_MIXED_INITIAL_RECOVERY_PASS;" in result.stdout
        assert b"BFIT_LIVE_MIXED_BROWSER_RECOVERY_PASS;" in result.stdout
        if follow:
            if workout:
                assert b"BFIT_AUTHENTICATED_MIXED_WORKOUT_PASS;" in result.stdout
                assert b"BFIT_PEER_DIARY_APPLY_PASS;" in result.stdout
                assert b"BFIT_PEER_FAMILY_APPLY_PASS;" in result.stdout
                assert b"BFIT_ACCOUNT_JOURNAL_PASS;" in result.stdout
                assert b"BFIT_JOURNAL_BROWSER_PASS;" in result.stdout
                assert b"BFIT_JOURNAL_NAVIGATION_PASS;" in result.stdout
                assert b"BFIT_JOURNAL_SESSION_LIFECYCLE_PASS;" in result.stdout
                assert b"BFIT_JOURNAL_EXPORT_BROWSER_PASS;" in result.stdout
                assert b"BFIT_COMBINED_CURRENT_JOURNAL_EXPORT_REVIEW_PASS;" in result.stdout
                assert b"BFIT_COMBINED_CURRENT_JOURNAL_EXPORT_HTTP_PASS;" in result.stdout
                assert b"BFIT_COMBINED_CURRENT_JOURNAL_EXPORT_BROWSER_PASS;" in result.stdout
                assert b"BFIT_PAUSED_DISABLED_INDEPENDENT_EXPORT_BROWSER_PASS;" in result.stdout
                print("BFIT_PAUSED_DISABLED_INDEPENDENT_EXPORT_BROWSER_PASS; actual browser download while paused and disabled, stale grants held, no training writes")
                print("BFIT_COMBINED_CURRENT_JOURNAL_EXPORT_BROWSER_PASS; actual download with exact archive digest and unchanged native records; pending journal blocks download")
                print("BFIT_COMBINED_CURRENT_JOURNAL_EXPORT_HTTP_PASS; explicit dual consent, exact one-use private archive delivery, replay held, no write")
                print("BFIT_COMBINED_CURRENT_JOURNAL_EXPORT_REVIEW_PASS; exact current workout/nutrition rows and eight verified journal commands; internal review only, no HTTP delivery")
                assert b"BFIT_JOURNAL_CONFLICT_REVIEW_PASS;" in result.stdout
                assert result.stdout.count(b"BFIT_ACCOUNT_DISK_DIARY_HOLD_PASS;")==4
                assert b"BFIT_ACCOUNT_TWO_DISK_REVIEW_PASS;" in result.stdout
                assert b"BFIT_ORIGINAL_DISK_FAMILY_CATCHUP_PASS;" in result.stdout
                assert b"BFIT_ORIGINAL_DISK_CATCHUP_RESTART_PASS;" in result.stdout
                print("BFIT_ORIGINAL_DISK_FAMILY_CATCHUP_PASS; verified disjoint program transfer to original independently edited device; original food diary unchanged")
                print("BFIT_ORIGINAL_DISK_CATCHUP_RESTART_PASS; same disk process restart, exact new program and original diary, incompatible diary append held")
                print("BFIT_ACCOUNT_TWO_DISK_REVIEW_PASS; both original disk profiles, distinct authenticated sessions and independent revocation, both reconnect orders, exact local records retained against current account; no automatic merge")
                print("BFIT_JOURNAL_CONFLICT_REVIEW_PASS; two original disks, offline edits, both reconnect orders, stale measurements retained through restart until explicit discard")
                print("BFIT_JOURNAL_EXPORT_BROWSER_PASS; explicit verified journal-only JSON download, exact eight-command history, no write or credentials")
                print("BFIT_JOURNAL_SESSION_LIFECYCLE_PASS; reviewed partial close and independent second-session start, original measured result retained")
                print("BFIT_JOURNAL_NAVIGATION_PASS; adjacent unplanned day and return to saved day, unchanged journal version and native records")
                print("BFIT_JOURNAL_BROWSER_PASS; Account settings, verified day, one committed set, acknowledgement lost, offline then reload, persistent outbox reconciled with no second write")
                assert result.stdout.count(b"BFIT_PEER_WORKOUT_APPLY_PASS;")==2
                print("BFIT_PEER_WORKOUT_APPLY_PASS; workout then food and food then workout, exact local transactions, offline persistence and duplicate hold")
                print("BFIT_PEER_DIARY_APPLY_PASS; independent account session and browser, matching local base, one sealed diary append, reload and offline persistence, replay and conflict held")
                print("BFIT_PEER_FAMILY_APPLY_PASS; actual restricted history and native semantic review, one confirmed new family, exact unrelated local rows, offline and reload persistence, replay held")
                assert one(db,"SELECT revision=5 AND generation=0 AND digest=%s AS result FROM bfit_training_candidate.head WHERE account_id=%s",(follow["nextDigest"],account))
                assert one(db,"SELECT count(*)=4 AS result FROM bfit_training_candidate.event WHERE account_id=%s",(account,))
                print("BFIT_AUTHENTICATED_MIXED_WORKOUT_PASS; server replayed real third push-up session at revision five, exact prior history, nutrition and other programs preserved, dropped response recovered")
                return
            if family:
                assert b"BFIT_AUTHENTICATED_MIXED_FAMILY_PASS;" in result.stdout
                assert one(db,"SELECT revision=4 AND generation=0 AND digest=%s AS result FROM bfit_training_candidate.head WHERE account_id=%s",(follow["nextDigest"],account))
                assert one(db,"SELECT count(*)=3 AS result FROM bfit_training_candidate.event WHERE account_id=%s",(account,))
                print("BFIT_AUTHENTICATED_MIXED_FAMILY_PASS; new pistol program at revision four, existing workout and nutrition bytes preserved, independent receipt and history after lost response")
                return
            if follow.get("reconcile"):
                assert b"BFIT_KEEP_BOTH_DISKS_PASS;" in result.stdout
                print("BFIT_KEEP_BOTH_DISKS_PASS; original losing browser, both consents, interrupted revision three, receipt and independent history, both original disks reconciled without reorder or duplicate")
            assert b"BFIT_AUTHENTICATED_MIXED_DIARY_PASS;" in result.stdout
            assert one(db,"SELECT revision=3 AND generation=0 AND digest=%s AS result FROM bfit_training_candidate.head WHERE account_id=%s",(follow["nextDigest"],account))
            assert one(db,"SELECT count(*)=2 AS result FROM bfit_training_candidate.event WHERE account_id=%s",(account,))
            print("BFIT_AUTHENTICATED_MIXED_DIARY_PASS; explicit account navigation, single new entry at revision three, lost response, restricted receipt and independent history, no replay")
            return
        assert b"BFIT_AUTHENTICATED_MIXED_LINK_PASS;" in result.stdout
        assert one(db,"SELECT count(*)=1 AS result FROM bfit_training_candidate.initial_receipt WHERE account_id=%s",(account,))
        assert one(db,"SELECT count(*)=1 AS result FROM bfit_training_candidate.anchor WHERE account_id=%s",(account,))
        print("BFIT_AUTHENTICATED_MIXED_LINK_PASS; More / Account settings, device review, separate consent, single-use browser confirmation, one reviewed anchor and receipt, dropped response, replay denied")
        print("BFIT_LIVE_MIXED_BROWSER_RECOVERY_PASS; actual account button, Chromium persistent pending intent, exact independent restricted receipt and head; disposable only")
        assert one(db,"SELECT revision=1 AND generation=0 AND digest=%s AS result FROM bfit_training_candidate.head WHERE account_id=%s",(p["digest"],account))
        print("BFIT_LIVE_MIXED_INITIAL_RECOVERY_PASS; exact authenticated readback through disposable restricted TLS readers; initial head unchanged")
    finally:
        for name in names.values():
            db.execute(sql.SQL("ALTER ROLE {} NOLOGIN PASSWORD NULL").format(sql.Identifier(name)))

def concurrent_diary(db):
    """Final standalone CI step; separate synthetic sessions and SQL transactions."""
    import threading,subprocess
    from concurrent.futures import ThreadPoolExecutor
    guard()
    assert os.environ.get("GITHUB_ACTIONS")=="true"
    assert one(db,"SELECT current_database()='bfit_synthetic' AND session_user='bfit_fixture' AS result")
    assert one(db,"SELECT NOT enabled AS result FROM bfit_account.customer_release_gate WHERE singleton")
    try:
        p,initial,first,second=check(db,stage="rival")
        account=p["account"]
        initial_session=str(uuid4())
        sessions=[str(uuid4()),str(uuid4())]
        with db.transaction():
            for sid in [initial_session,*sessions]:db.execute("INSERT INTO auth.sessions VALUES (%s,%s,NULL)",(sid,SUBJECT))
        # Before either competing write, qualify actual mixed readback of the committed initial state.
        qualify_connected_initial_readback(db,p,initial,initial_session)
        barrier=threading.Barrier(2,timeout=10)
        stmt="SELECT bfit_account.customer_append_reviewed_mixed_diary(%s::uuid,%s::uuid,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) AS result"
        def write(item):
            index,argv=item
            with connect() as worker,worker.transaction():
                worker.execute("SET LOCAL lock_timeout='5s'")
                worker.execute("SET LOCAL statement_timeout='15s'")
                pid=one(worker,"SELECT pg_backend_pid() AS result")
                set_claims(worker,dict(claims(worker),session_id=sessions[index]))
                worker.execute("SET LOCAL ROLE bfit_customer_native_write_gateway")
                barrier.wait()
                return pid,one(worker,stmt,argv)
        candidates=[first,second]
        with ThreadPoolExecutor(max_workers=2) as pool:
            outcomes=list(pool.map(write,enumerate(candidates)))
        assert len({pid for pid,_ in outcomes})==2
        successes=[i for i,(_,r) in enumerate(outcomes) if r.get("status")=="committed"]
        assert len(successes)==1
        winner=successes[0];loser=1-winner
        expected=candidates[winner][10]
        assert outcomes[winner][1]=={"status":"committed","revision":2,"digest":expected,"releaseAdmission":False}
        assert outcomes[loser][1]==HOLD
        assert one(db,"SELECT count(*)=1 AS result FROM bfit_training_candidate.event WHERE account_id=%s",(account,))
        # Both sessions can independently verify the winner's receipt and
        # exact history; neither can turn the losing intent into a receipt.
        for sid in sessions:
            with db.transaction():
                set_claims(db,dict(claims(db),session_id=sid))
                db.execute("SET LOCAL ROLE bfit_customer_receipt_gateway")
                for index,argv in enumerate(candidates):
                    result=one(db,"SELECT bfit_account.customer_mixed_diary_receipt(%s::uuid,%s::uuid,%s,%s,%s,%s) AS result",(account,argv[1],1,p["digest"],argv[10],argv[9]))
                    assert result==({"status":"receipt-verified","revision":2,"digest":expected,"releaseAdmission":False} if index==winner else HOLD)
                db.execute("RESET ROLE")
                db.execute("SET LOCAL ROLE bfit_customer_history_gateway")
                assert one(db,"SELECT bfit_account.customer_mixed_recurring_history_head(%s::uuid) AS result",(account,))=={"status":"head-verified","revision":2,"generation":0,"digest":expected,"releaseAdmission":False}
                packet=one(db,"SELECT bfit_account.customer_mixed_recurring_history_snapshot(%s::uuid,%s,%s) AS result",(account,2,expected))
                reviewed=subprocess.run(["node",str(ROOT/"check-customer-mixed-history.fixture.mjs")],input=raw(dict(subject=SUBJECT,packet=packet,trustedRevision=2,trustedDigest=expected,trustedInitialDigest=p["digest"],trustedSourceDigest=p["sourceDigest"],trustedRequest=initial)),text=True,capture_output=True,timeout=15)
                assert reviewed.returncode==0 and "BFIT_CURRENT_MIXED_RECURRING_HISTORY_PASS;" in reviewed.stdout
        # Qualify a newly reviewed explicit append of the losing native
        # entry against the actual winner. No stale intent is reused; the
        # same restricted writer, receipt and history lanes are exercised.
        # Roll back this alternate history before the established journey.
        rebase=p["rebaseCandidates"][winner]
        assert rebase["baseDigest"]==expected and rebase["priorRaw"]==candidates[winner][8]
        assert rebase["sourceDigest"]==candidates[loser][9]
        assert sha(rebase["nextRaw"])==rebase["nextDigest"]
        food_key="bfit-nutrition-v1:"+SUBJECT
        winning_rows=dict(json.loads(rebase["priorRaw"]))
        losing_rows=dict(json.loads(candidates[loser][8]))
        proposed_rows=dict(json.loads(rebase["nextRaw"]))
        def entries(rows):return json.loads(rows[food_key])["nutrition"]["diary"]["entries"]
        assert entries(proposed_rows)==entries(winning_rows)+[entries(losing_rows)[-1]]
        assert {k:v for k,v in proposed_rows.items() if k!=food_key}=={k:v for k,v in winning_rows.items() if k!=food_key}
        rebased_args=(account,str(uuid4()),p["controlRevision"],p["consentGeneration"],p["sessionEpoch"],2,expected,rebase["priorRaw"],rebase["nextRaw"],rebase["sourceDigest"],rebase["nextDigest"],True,True)
        with db.transaction(force_rollback=True):
            set_claims(db,dict(claims(db),session_id=sessions[loser]))
            db.execute("SET LOCAL ROLE bfit_customer_native_write_gateway")
            assert one(db,stmt,candidates[loser])==HOLD
            assert one(db,stmt,rebased_args[:-1]+(False,))==HOLD
            assert one(db,stmt,rebased_args)=={"status":"committed","revision":3,"digest":rebase["nextDigest"],"releaseAdmission":False}
            assert one(db,stmt,rebased_args)["status"]=="replay-noop"
            db.execute("RESET ROLE")
            for sid in sessions:
                set_claims(db,dict(claims(db),session_id=sid))
                db.execute("SET LOCAL ROLE bfit_customer_receipt_gateway")
                assert one(db,"SELECT bfit_account.customer_mixed_diary_receipt(%s::uuid,%s::uuid,%s,%s,%s,%s) AS result",(account,rebased_args[1],2,expected,rebase["nextDigest"],rebase["sourceDigest"]))=={"status":"receipt-verified","revision":3,"digest":rebase["nextDigest"],"releaseAdmission":False}
                db.execute("RESET ROLE")
                db.execute("SET LOCAL ROLE bfit_customer_history_gateway")
                assert one(db,"SELECT bfit_account.customer_mixed_recurring_history_head(%s::uuid) AS result",(account,))=={"status":"head-verified","revision":3,"generation":0,"digest":rebase["nextDigest"],"releaseAdmission":False}
                snapshot=one(db,"SELECT bfit_account.customer_mixed_recurring_history_snapshot(%s::uuid,%s,%s) AS result",(account,3,rebase["nextDigest"]))
                reviewed=subprocess.run(["node",str(ROOT/"check-customer-mixed-history.fixture.mjs")],input=raw(dict(subject=SUBJECT,packet=snapshot,trustedRevision=3,trustedDigest=rebase["nextDigest"],trustedInitialDigest=p["digest"],trustedSourceDigest=p["sourceDigest"],trustedRequest=initial)),text=True,capture_output=True,timeout=15)
                assert reviewed.returncode==0 and "BFIT_CURRENT_MIXED_RECURRING_HISTORY_PASS;" in reviewed.stdout
                db.execute("RESET ROLE")
            assert one(db,"SELECT count(*)=2 AS result FROM bfit_training_candidate.event WHERE account_id=%s",(account,))
        assert one(db,"SELECT revision=2 AND digest=%s AS result FROM bfit_training_candidate.head WHERE account_id=%s",(expected,account))
        assert one(db,"SELECT count(*)=1 AS result FROM bfit_training_candidate.event WHERE account_id=%s",(account,))
        print("BFIT_MIXED_DIARY_REBASE_SQL_APPEND_PASS; actual winning account head, newly reviewed losing native entry, both preserved, two session-scoped receipt/history reads, stale and replay held, rollback-only")
        if os.environ.get("BFIT_DIARY_HISTORY")=="keep-both":
            sid=str(uuid4())
            db.execute("INSERT INTO auth.sessions VALUES (%s,%s,NULL)",(sid,SUBJECT))
            qualify_connected_initial_readback(db,p,initial,sid,dict(rebase,label=("primary","peer")[loser],reconcile=True))
            assert one(db,"SELECT count(*)=2 AS result FROM bfit_training_candidate.event WHERE account_id=%s",(account,))
            return
        # Revoke the losing synthetic session after its independent readback.
        # Keep the winning session and exact committed training state intact.
        revoked=sessions[loser]
        revoked_claims=dict(claims(db),session_id=revoked)
        db.execute("DELETE FROM auth.sessions WHERE id=%s",(revoked,))
        winning=candidates[winner]
        receipt_query="SELECT bfit_account.customer_mixed_diary_receipt(%s::uuid,%s::uuid,%s,%s,%s,%s) AS result"
        receipt_args=(account,winning[1],1,p["digest"],winning[10],winning[9])
        head_query="SELECT bfit_account.customer_mixed_recurring_history_head(%s::uuid) AS result"
        with connect() as worker,worker.transaction():
            set_claims(worker,revoked_claims)
            worker.execute("SET LOCAL ROLE bfit_customer_receipt_gateway")
            assert one(worker,receipt_query,receipt_args)==HOLD
            worker.execute("RESET ROLE")
            worker.execute("SET LOCAL ROLE bfit_customer_history_gateway")
            assert one(worker,head_query,(account,))==HOLD
            assert one(worker,"SELECT bfit_account.customer_mixed_recurring_history_snapshot(%s::uuid,%s,%s) AS result",(account,2,expected))==HOLD
            worker.execute("RESET ROLE")
            worker.execute("SET LOCAL ROLE bfit_customer_native_write_gateway")
            assert one(worker,stmt,candidates[loser])==HOLD
        with connect() as worker,worker.transaction():
            set_claims(worker,dict(claims(worker),session_id=sessions[winner]))
            worker.execute("SET LOCAL ROLE bfit_customer_receipt_gateway")
            assert one(worker,receipt_query,receipt_args)=={"status":"receipt-verified","revision":2,"digest":expected,"releaseAdmission":False}
            worker.execute("RESET ROLE")
            worker.execute("SET LOCAL ROLE bfit_customer_history_gateway")
            assert one(worker,head_query,(account,))=={"status":"head-verified","revision":2,"generation":0,"digest":expected,"releaseAdmission":False}
        assert one(db,"SELECT count(*)=1 AS result FROM bfit_training_candidate.event WHERE account_id=%s",(account,))
        print("BFIT_CONCURRENT_DIARY_SESSION_FENCE_PASS; revoked synthetic session denied receipt, history, write; remaining session and exact head preserved")
        print("BFIT_CONCURRENT_NATIVE_DIARY_SQL_PASS; two synthetic sessions, independent PostgreSQL connections, one winning write, stale receipt denied, exact independent history; disposable CI only")
        follow=(p["increment"] if winner==0 else p["peerDiary"])["follow"]
        assert follow["baseDigest"]==expected
        # Each browser sign-in needs its own provider session. The initial
        # browser revoked its binding, and the state vault intentionally keeps
        # (subject, session) unique even after revocation. Never recycle either
        # competitor's identity when reopening the winning guest database.
        diary_session,family_session=str(uuid4()),str(uuid4())
        assert len(set(sessions+[diary_session,family_session]))==4
        with db.transaction():
            for sid in (diary_session,family_session):
                db.execute("INSERT INTO auth.sessions VALUES (%s,%s,NULL)",(sid,SUBJECT))
        qualify_connected_initial_readback(db,p,initial,diary_session,follow)
        qualify_connected_initial_readback(db,p,initial,family_session,follow["program"])
        edit_session=str(uuid4())
        with db.transaction():
            db.execute("INSERT INTO auth.sessions VALUES (%s,%s,NULL)",(edit_session,SUBJECT))
        qualify_connected_initial_readback(db,p,initial,edit_session,follow["edit"])
        assert one(db,"SELECT count(*)=8 AND max(version)=8 AND min(mixed_revision)=5 AND max(mixed_revision)=5 AS result FROM bfit_training_candidate.customer_journal WHERE account_id=%s",(account,))
        with db.transaction(force_rollback=True):
            def journal_read(session):
                set_claims(db,dict(claims(db),session_id=session))
                db.execute("SET LOCAL ROLE bfit_customer_history_gateway")
                try:return one(db,"SELECT bfit_account.customer_journal_read(%s::uuid) AS result",(account,))
                finally:db.execute("RESET ROLE")
            def export_read(session,requested=account,training=True,nutrition=True):
                set_claims(db,dict(claims(db),session_id=session))
                db.execute("SET LOCAL ROLE bfit_customer_history_gateway")
                try:return one(db,"SELECT bfit_account.customer_journal_export_read(%s::uuid,%s,%s) AS result",(requested,training,nutrition))
                finally:db.execute("RESET ROLE")
            def origin_read(session,requested=account):
                set_claims(db,dict(claims(db),session_id=session))
                db.execute("SET LOCAL ROLE bfit_customer_history_gateway")
                try:return one(db,"SELECT bfit_account.customer_mixed_origin(%s::uuid) AS result",(requested,))
                finally:db.execute("RESET ROLE")
            origin=origin_read(sessions[winner])
            assert origin["operation"]=="mixed-initial-receipt" and origin["account"]==account
            assert origin_read(revoked)==HOLD and origin_read(sessions[winner],str(uuid4()))==HOLD
            assert journal_read(revoked)==HOLD
            active=journal_read(sessions[winner])
            assert len(active["commands"])==8
            assert export_read(sessions[winner])==active
            assert export_read(revoked)==HOLD
            assert export_read(sessions[winner],str(uuid4()))==HOLD
            assert export_read(sessions[winner],training=False)==HOLD
            assert export_read(sessions[winner],nutrition=False)==HOLD
            db.execute("UPDATE bfit_training_candidate.consent SET enabled=false,revision=revision+1,epoch=epoch+1 WHERE account_id=%s",(account,))
            assert journal_read(sessions[winner])==HOLD
            disabled=dict(active,consentRevision=active["consentRevision"]+1,epoch=active["epoch"]+1)
            assert export_read(sessions[winner])==disabled
            db.execute("UPDATE bfit_account.identity SET lifecycle='paused',revision=revision+1 WHERE account_id=%s",(account,))
            paused=dict(disabled,identityRevision=active["identityRevision"]+1)
            assert journal_read(sessions[winner])==HOLD
            assert export_read(sessions[winner])==paused
            assert origin_read(sessions[winner])==origin
            assert export_read(revoked)==HOLD
            assert one(db,"SELECT NOT enabled AS result FROM bfit_training_candidate.consent WHERE account_id=%s",(account,))
            assert one(db,"SELECT lifecycle='paused' AS result FROM bfit_account.identity WHERE account_id=%s",(account,))
            assert one(db,"SELECT count(*)=8 AS result FROM bfit_training_candidate.customer_journal WHERE account_id=%s",(account,))
        with db.transaction(force_rollback=True):
            db.execute("UPDATE bfit_account.identity SET lifecycle='deletion-review',revision=revision+1 WHERE account_id=%s",(account,))
            assert journal_read(sessions[winner])==HOLD
            assert export_read(sessions[winner])==HOLD
            assert origin_read(sessions[winner])==HOLD
        with db.transaction():
            assert journal_read(sessions[winner])==active
            assert export_read(sessions[winner])==active
        print("BFIT_MIXED_ORIGIN_SCOPE_SQL_PASS; own original receipt binding, paused unchanged, foreign/revoked/deletion held")
        print("BFIT_JOURNAL_EXPORT_LIFECYCLE_SQL_PASS; exact current commands, active enabled and disabled and paused export, revoked/foreign/deletion and missing consent denied; active sync reader unchanged; disposable rollback only")
        # Qualify the existing reviewed training purge against the real
        # journal commands above, not a synthetic empty journal. All effects
        # roll back in this disposable PostgreSQL database; no provider call.
        with db.transaction(force_rollback=True):
            db.execute((ROOT/"customer-partition-purge-candidate.sql").read_text())
            purge_sig="bfit_account.customer_purge_reviewed_training(uuid,uuid,bigint,bigint,bigint,boolean)"
            purge_stmt="SELECT bfit_account.customer_purge_reviewed_training(%s::uuid,%s::uuid,%s,%s,%s,%s) AS result"
            for role in ("anon","authenticated","service_role","authenticator","bfit_customer_native_write_gateway","bfit_customer_history_gateway","bfit_customer_receipt_gateway"):
                assert not one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",(role,purge_sig))
            db.execute("CREATE ROLE bfit_journal_purge_fixture NOLOGIN NOINHERIT NOBYPASSRLS")
            db.execute("GRANT USAGE ON SCHEMA bfit_account TO bfit_journal_purge_fixture")
            db.execute("GRANT EXECUTE ON FUNCTION "+purge_sig+" TO bfit_journal_purge_fixture")
            set_claims(db,dict(claims(db),session_id=sessions[winner]))
            identity=one(db,"SELECT revision AS result FROM bfit_account.identity WHERE account_id=%s",(account,))
            consent=one(db,"SELECT jsonb_build_array(revision,epoch) AS result FROM bfit_training_candidate.consent WHERE account_id=%s",(account,))
            tables=("customer_journal","partition_entry_index","partition_manifest_page","partition_manifest","partition_page","initial_receipt","anchor","event","head")
            def inventory(own):
                return [one(db,"SELECT count(*) AS result FROM bfit_training_candidate."+t+(" WHERE account_id=%s" if own else " WHERE account_id<>%s"),(account,)) for t in tables]
            before,foreign=inventory(True),inventory(False)
            assert before[0]==8 and before[-1]==1
            # Compare actual unrelated row contents, not just counts.
            def sealed_inventory(own):
                return [sha(raw(one(db,"SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),'[]'::jsonb) AS result FROM bfit_training_candidate."+name+" t WHERE account_id"+("=%s" if own else "<>%s"),(account,)))) for name in tables]
            own_seals,foreign_seals=sealed_inventory(True),sealed_inventory(False)
            stale_state=journal_read(sessions[winner])
            assert len(stale_state["commands"])==8
            stale_batch=Jsonb([stale_state["commands"][-1]])
            pending_batch=Jsonb([raw(dict(id="fixture-post-purge-held",epoch=1,expectedVersion=8,type="pause",date="2027-09-01"))])
            def append_after_fence(batch):
                set_claims(db,dict(claims(db),session_id=sessions[winner]))
                db.execute("SET LOCAL ROLE bfit_customer_native_write_gateway")
                try:
                    return one(db,"SELECT bfit_account.customer_journal_append(%s::uuid,%s,%s,true) AS result",(account,Jsonb(stale_state),batch))
                finally:db.execute("RESET ROLE")
            def purge(args):
                db.execute("SET LOCAL ROLE bfit_journal_purge_fixture")
                try:return one(db,purge_stmt,args)
                finally:db.execute("RESET ROLE")
            assert purge((account,SUBJECT,identity,*consent,True))==HOLD
            assert inventory(True)==before
            db.execute("UPDATE bfit_account.identity SET lifecycle='deletion-review',revision=revision+1 WHERE account_id=%s",(account,))
            db.execute("UPDATE bfit_training_candidate.consent SET enabled=false,revision=revision+1,epoch=epoch+1 WHERE account_id=%s",(account,))
            args=(account,SUBJECT,identity+1,consent[0]+1,consent[1]+1,True)
            for denied in [args[:-1]+(False,),(account,SUBJECT,identity,*args[3:]),(account,str(uuid4()),*args[2:])]:
                assert purge(denied)==HOLD
                assert inventory(True)==before
            assert purge(args)=={"status":"training-data-purged","identityRetained":True,"providerErasureComplete":False,"releaseAdmission":False}
            assert inventory(True)==[0]*len(tables)
            assert inventory(False)==foreign
            assert sealed_inventory(False)==foreign_seals
            assert journal_read(sessions[winner])==HOLD
            # Stale authenticated replay and a newly queued command based on
            # the deleted head must both hold. They cannot recreate journal data.
            assert append_after_fence(stale_batch)==HOLD
            assert append_after_fence(pending_batch)==HOLD
            assert inventory(True)==[0]*len(tables)
            assert sealed_inventory(False)==foreign_seals
            assert one(db,"SELECT lifecycle='deletion-review' AS result FROM bfit_account.identity WHERE account_id=%s",(account,))
            assert purge(args)=={"status":"training-data-purged","identityRetained":True,"providerErasureComplete":False,"releaseAdmission":False}
            assert inventory(True)==[0]*len(tables)
            # Current deletion evidence is held independently in fixture
            # memory, not obtained from the simulated restored database.
            # This is a scoped read-only resurrection detector, not a
            # provider backup, trusted external ledger or restore approval.
            def fence_snapshot():
                return one(db,"SELECT jsonb_build_array(i.lifecycle,i.revision,c.enabled,c.revision,c.epoch) AS result FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id) WHERE i.account_id=%s",(account,))
            current_deletion_fence=fence_snapshot()
            assert current_deletion_fence==["deletion-review",identity+1,False,consent[0]+1,consent[1]+1]
            def read_only_restore_review():
                if fence_snapshot()!=current_deletion_fence:
                    return "fence-hold"
                if inventory(True)!=[0]*len(tables):
                    return "resurrection-hold"
                if sealed_inventory(False)!=foreign_seals:
                    return "unrelated-hold"
                return "scoped-inventory-reviewed"
            assert read_only_restore_review()=="scoped-inventory-reviewed"
        # The rollback restores exact pre-purge data, like a stale snapshot
        # in this disposable fixture. Reject stale fence first, then prove
        # that restoring the current fence alone cannot admit resurrected
        # journal/history rows. Never repair or erase during this review.
        assert read_only_restore_review()=="fence-hold"
        with db.transaction(force_rollback=True):
            db.execute("UPDATE bfit_account.identity SET lifecycle='deletion-review',revision=revision+1 WHERE account_id=%s",(account,))
            db.execute("UPDATE bfit_training_candidate.consent SET enabled=false,revision=revision+1,epoch=epoch+1 WHERE account_id=%s",(account,))
            assert fence_snapshot()==current_deletion_fence
            assert read_only_restore_review()=="resurrection-hold"
            assert sealed_inventory(True)==own_seals and sealed_inventory(False)==foreign_seals
        print("BFIT_CURRENT_JOURNAL_BACKUP_RESURRECTION_REVIEW_PASS; current independent fixture fence, nine scoped table inventories including actual journal; stale fence and revived data denied; no actual backup or restore admission")
        assert one(db,"SELECT count(*)=8 AS result FROM bfit_training_candidate.customer_journal WHERE account_id=%s",(account,))
        assert sealed_inventory(True)==own_seals and sealed_inventory(False)==foreign_seals
        print("BFIT_ACCOUNT_JOURNAL_PURGE_REPLAY_FENCE_PASS; stale authenticated replay and pending save denied after purge, exact unrelated rows unchanged, full original row seals restored by disposable rollback; no provider or backup erasure claim")
        print("BFIT_ACCOUNT_JOURNAL_PURGE_PASS; actual eight commands, reviewed restricted training purge, cascade, stale and foreign denial, unrelated inventory retained, fixture rollback; provider and device erasure not claimed")
        print("BFIT_ACCOUNT_JOURNAL_PASS; eight pinned commands on mixed revision five, fresh authenticated readback, stale version, revoked session, paused consent and deletion review held")
    finally:
        db.execute("UPDATE bfit_account.customer_release_gate SET enabled=false")
        assert one(db,"SELECT NOT enabled AS result FROM bfit_account.customer_release_gate WHERE singleton")

def main():
    guard()
    with connect() as db:
        if sys.argv[1:]==["prepare"]:print(raw(prepare(db)))
        elif sys.argv[1:]==["check"]:check(db)
        elif sys.argv[1:]==["connected"]:connected(db)
        elif sys.argv[1:]==["concurrent-diary"]:concurrent_diary(db)
        else:raise AssertionError("fixture mode")
if __name__=="__main__":main()
