"""Actual disposable PG17 storage compatibility, not an admission or hosted migration."""
import copy,os,unittest
from psycopg.types.json import Jsonb
from .store import connect
from .history_shadow_rehearsal import ci_only
from .nine_family_server_preflight import KEYS,raw_digest
from .test_all_scope_delta_transport_candidate import ROOT,compact,definition

A="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
B="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
U="11111111-1111-4111-8111-111111111111"
V="22222222-2222-4222-8222-222222222222"
FIRST="bfit_admitted_qa_history_first_link-applied-20261210065910.sql"
PRIOR="bfit_admitted_qa_history_increment-applied-20261210071819.sql"
ROLE="bfit_fixture_mixed_reader"
WW="bfit-weekend-warrior-v1"

@unittest.skipUnless(os.environ.get("CI")=="true" and os.environ.get("BFIT_SYNTHETIC_DSN"),"local CI only")
class StoredMixedHistoryReader(unittest.TestCase):
    def test_applied_storage_and_legacy_prefix(self):
        ci_only()
        keys=sorted(KEYS)
        seed=[[k,compact({"history":[],"note":"é🏃"})] for k in keys]
        visit=dict(done=False,note="",mode="Cardio")
        seed[keys.index(WW)][1]=compact({"logs":{"1-0":visit,"1-1":visit},"note":"🏃"})
        snapshots=[copy.deepcopy(seed)]
        order=[WW,*[k for k in keys if k!=WW],WW]
        for i,k in enumerate(order):
            n=copy.deepcopy(snapshots[-1])
            if k==WW:
                import json
                v=json.loads(n[keys.index(k)][1]);v["logs"]["1-0" if i==0 else "1-1"]["done"]=True
            else:v={"history":["done 🏋️"],"note":"é🏃"}
            n[keys.index(k)][1]=compact(v);snapshots.append(n)
        denials=0
        with connect() as db,db.transaction(force_rollback=True):
            db.execute("SET LOCAL statement_timeout='10s'")
            db.execute("CREATE SCHEMA bfit_account")
            db.execute("CREATE TABLE bfit_account.identity(account_id uuid PRIMARY KEY,auth_subject uuid NOT NULL)")
            db.execute("CREATE SCHEMA bfit_training_candidate")
            src=(ROOT/"bfit_dormant_training_history-applied-20261210063703.sql").read_text()
            start=src.index("CREATE TABLE bfit_training_candidate.head (")
            end=src.index("REVOKE ALL ON ALL TABLES IN SCHEMA bfit_training_candidate",start)
            db.execute(src[start:end]) # exact head/event/anchor DDL and FORCE RLS
            db.execute("ALTER TABLE bfit_account.identity ENABLE ROW LEVEL SECURITY")
            db.execute("ALTER TABLE bfit_account.identity FORCE ROW LEVEL SECURITY")
            for name,source in (("qa_canonical_nine",FIRST),("qa_delta_fingerprint",PRIOR),("qa_weekend_delta",PRIOR),("qa_recover_history",PRIOR)):
                db.execute(definition(source,name))
            db.execute((ROOT/"candidates/all_scope_delta_transport_candidate.sql").read_text())
            db.execute((ROOT/"candidates/stored_mixed_history_reader_candidate.sql").read_text())
            db.execute("CREATE ROLE "+ROLE+" NOLOGIN NOINHERIT NOBYPASSRLS")
            self.assertFalse(db.execute("SELECT has_function_privilege(%s,'bfit_account.candidate_read_stored_chain(uuid,bigint,boolean)','EXECUTE') ok",(ROLE,)).fetchone()["ok"])
            db.execute("GRANT USAGE ON SCHEMA bfit_account,bfit_training_candidate TO "+ROLE)
            db.execute("GRANT SELECT ON bfit_account.identity,bfit_training_candidate.head,bfit_training_candidate.anchor,bfit_training_candidate.event TO "+ROLE)
            # Reuse the actual owner-binding policy predicates, changing only the fixture role.
            for name in ("reader_identity","reader_head","reader_anchor","reader_event"):
                start=src.index("CREATE POLICY "+name+" ON ")
                end=src.index(";",start)+1
                db.execute(src[start:end].replace("bfit_training_reader",ROLE))
            db.execute("GRANT EXECUTE ON FUNCTION bfit_account.candidate_read_stored_chain(uuid,bigint,boolean),bfit_account.candidate_recover_scope_chain(jsonb,jsonb,bigint),bfit_account.candidate_scope_delta(text,text,bigint),bfit_account.candidate_apply_scope_delta(text,jsonb,bigint) TO "+ROLE)
            for account,subject in ((A,U),(B,V)):
                db.execute("INSERT INTO bfit_account.identity VALUES(%s,%s)",(account,subject))
                db.execute("INSERT INTO bfit_training_candidate.head(account_id,revision,digest) VALUES(%s,1,%s)",(account,raw_digest(seed)))
                db.execute("INSERT INTO bfit_training_candidate.anchor(account_id,revision,digest,body) VALUES(%s,1,%s,%s)",(account,raw_digest(seed),Jsonb(dict(revision=1,digest=raw_digest(seed),rows=seed))))
            for i in range(1,len(snapshots)):
                rev=i+1;before=compact(snapshots[i-1]);after=compact(snapshots[i])
                name=("qa_weekend_delta" if i==1 else "candidate_scope_delta")
                delta=db.execute("SELECT bfit_account."+name+"(%s,%s,%s) d",(before,after,rev)).fetchone()["d"]
                self.assertIsNotNone(delta)
                intent=("fixture-hosted-" if i==1 else "fixture-private-v1-")+f"00000000-0000-4000-8000-{i:012d}"
                fp=db.execute("SELECT bfit_account.qa_delta_fingerprint(%s) h",(Jsonb(delta),)).fetchone()["h"]
                db.execute("INSERT INTO bfit_training_candidate.event(account_id,revision,intent,base_digest,next_digest,fingerprint,body) VALUES(%s,%s,%s,%s,%s,%s,%s)",(A,rev,intent,delta["baseDigest"],delta["nextDigest"],fp,Jsonb(delta)))
                db.execute("UPDATE bfit_training_candidate.head SET revision=%s,digest=%s WHERE account_id=%s",(rev,delta["nextDigest"],A))
            head=len(snapshots)
            def call(target,export=False,account=A,subject=U,bound=None):
                db.execute("SELECT set_config('bfit.training_account',%s,true),set_config('bfit.training_subject',%s,true)",(account if bound is None else bound,subject))
                db.execute("SET LOCAL ROLE "+ROLE)
                try:return db.execute("SELECT bfit_account.candidate_read_stored_chain(%s,%s,%s) r",(account,target,export)).fetchone()["r"]
                finally:db.execute("RESET ROLE")
            db.execute("SELECT set_config('bfit.training_account',%s,true),set_config('bfit.training_subject',%s,true)",(A,U))
            self.assertEqual(db.execute("SELECT bfit_account.qa_recover_history(%s,2) r",(A,)).fetchone()["r"],compact(snapshots[1]))
            self.assertIsNone(db.execute("SELECT bfit_account.qa_recover_history(%s,%s) r",(A,head)).fetchone()["r"])
            for n,rows in enumerate(snapshots,1):
                self.assertEqual(call(n),dict(revision=n,digest=raw_digest(rows),payload=compact(rows),localRecordsChanged=False,restoreAuthorized=False,releaseAdmission=False))
            exported=call(head,True)
            self.assertEqual(exported["highWater"],head)
            self.assertEqual(exported["records"],[dict(revision=n,digest=raw_digest(rows),payload=compact(rows)) for n,rows in enumerate(snapshots,1)])
            self.assertIs(exported["completeAccountExport"],False);self.assertIs(exported["releaseAdmission"],False)
            for args in (dict(target=0),dict(target=17),dict(target=head+1),dict(target=2,export=True),dict(target=1,account=B),dict(target=1,subject=""),dict(target=1,bound=B)):
                self.assertIsNone(call(**args));denials+=1
            for sql,args in (
                ("UPDATE bfit_training_candidate.head SET digest=%s WHERE account_id=%s",("0"*64,A)),
                ("UPDATE bfit_training_candidate.head SET generation=1 WHERE account_id=%s",(A,)),
                ("UPDATE bfit_training_candidate.head SET revision=2 WHERE account_id=%s",(A,)),
                ("UPDATE bfit_training_candidate.event SET fingerprint=%s WHERE account_id=%s AND revision=3",("0"*64,A)),
                ("DELETE FROM bfit_training_candidate.event WHERE account_id=%s AND revision=3",(A,)),
                ("UPDATE bfit_training_candidate.event SET intent='unknown-format' WHERE account_id=%s AND revision=3",(A,)),
                ("UPDATE bfit_training_candidate.event SET intent='fixture-hosted-00000000-0000-4000-8000-999999999999' WHERE account_id=%s AND revision=%s",(A,head)),
                ("UPDATE bfit_training_candidate.anchor SET body=body||'{\"extra\":true}'::jsonb WHERE account_id=%s",(A,)),
            ):
                with db.transaction(force_rollback=True):
                    db.execute(sql,args);self.assertIsNone(call(1));denials+=1
            self.assertEqual(call(head,True),exported)
            self.assertEqual(call(1,account=B,subject=V)["payload"],compact(seed))
            self.assertEqual(db.execute("SELECT count(*) n FROM bfit_training_candidate.event").fetchone()["n"],10)

            # Independent origin metadata fence. No legacy backfill or
            # assumption that metadata alone authenticates a receipt.
            from psycopg.errors import InsufficientPrivilege,ForeignKeyViolation
            db.execute((ROOT/"candidates/stored_event_origin_candidate.sql").read_text())
            sig="bfit_account.candidate_match_receipt_origin(uuid,bigint,text,uuid,bigint,bigint,bigint,text)"
            self.assertFalse(db.execute("SELECT has_function_privilege(%s,%s,'EXECUTE') ok",(ROLE,sig)).fetchone()["ok"])
            db.execute("GRANT EXECUTE ON FUNCTION "+sig+" TO "+ROLE)
            db.execute("GRANT SELECT ON bfit_training_candidate.event_origin TO "+ROLE)
            start=src.index("CREATE POLICY reader_event ON ")
            end=src.index(";",start)+1
            policy=src[start:end].replace("reader_event ON bfit_training_candidate.event","reader_origin ON bfit_training_candidate.event_origin").replace("bfit_training_reader",ROLE)
            db.execute(policy)
            events=db.execute("SELECT * FROM bfit_training_candidate.event WHERE account_id=%s ORDER BY revision",(A,)).fetchall()
            legacy=events[0];new=events[1]
            def match(e=new,subject=U,identity=3,consent=4,epoch=2,account=A,digest=None):
                db.execute("SELECT set_config('bfit.training_account',%s,true),set_config('bfit.training_subject',%s,true)",(account,subject))
                db.execute("SET LOCAL ROLE "+ROLE)
                try:
                    return db.execute("SELECT bfit_account.candidate_match_receipt_origin(%s,%s,%s,%s,%s,%s,%s,%s) ok",(account,e["revision"],e["intent"],subject,identity,consent,epoch,e["next_digest"] if digest is None else digest)).fetchone()["ok"]
                finally:db.execute("RESET ROLE")
            self.assertFalse(match(legacy));self.assertFalse(match())
            for e in events[1:]:
                db.execute("""INSERT INTO bfit_training_candidate.event_origin
                    (account_id,revision,next_digest,base_digest,fingerprint,intent,origin_version,subject,identity_revision,consent_revision,epoch,validator_seal,write_kid)
                    VALUES(%s,%s,%s,%s,%s,%s,'fixture-signed-origin-v1',%s,3,4,2,%s,'fixture-key')""",
                    (A,e["revision"],e["next_digest"],e["base_digest"],e["fingerprint"],e["intent"],U,"c"*64))
                self.assertTrue(match(e))
            for kw in (dict(e=legacy),dict(subject=V),dict(identity=4),dict(consent=5),dict(epoch=3),dict(account=B),dict(digest="0"*64)):
                self.assertFalse(match(**kw))
            for column in ("base_digest","fingerprint"):
                with db.transaction(force_rollback=True):
                    db.execute("UPDATE bfit_training_candidate.event_origin SET "+column+"=%s WHERE account_id=%s AND revision=3",("0"*64,A))
                    self.assertFalse(match())
            with self.assertRaises(ForeignKeyViolation):
                with db.transaction():
                    db.execute("DELETE FROM bfit_training_candidate.event WHERE account_id=%s AND revision=3",(A,))
            db.execute("SET LOCAL ROLE "+ROLE)
            try:
                with self.assertRaises(InsufficientPrivilege):
                    with db.transaction():db.execute("DELETE FROM bfit_training_candidate.event_origin")
            finally:db.execute("RESET ROLE")
            self.assertEqual(call(head,True),exported)
            self.assertEqual(db.execute("SELECT count(*) n FROM bfit_training_candidate.event_origin").fetchone()["n"],9)
            print("STORED_EVENT_ORIGIN_FIXTURE_PASS; origins=9; legacy_not_backfilled=true; stale_consent_denied=true; read_only=true; explicit_erasure_order=true; hosted=false; release_admission=false")
        self.assertEqual(denials,15)
        print("STORED_MIXED_HISTORY_READER_FIXTURE_PASS; revisions=11; scopes=9; denials=15; legacy_prefix=true; export_exact=true; rival_preserved=true; hosted=false; release_admission=false")
