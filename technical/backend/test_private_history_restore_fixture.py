"""Local, rollback-only nine-family restore-copy review qualification."""
import os,json,secrets,hmac,hashlib,unittest
from psycopg.types.json import Jsonb
from psycopg.errors import InsufficientPrivilege
from .store import connect
from .rotated_private_transaction_fixture import install,CLOCK
from .test_private_session_fence_fixture import SCHEMA,ENTRY,A,B,S,X,Y
from .test_all_scope_delta_transport_candidate import compact,definition
from .test_hosted_increment_admission_ticket import envelope
from .hosted_increment_admission_ticket import issue
from .nine_family_server_preflight import KEYS,raw_digest
from .increment_nine_durable import ALL_SCOPES

K="bfit_key_rotation_fixture.keyring"
HOLD=dict(status="review-required",releaseAdmission=False)

@unittest.skipUnless(os.environ.get("CI")=="true" and os.environ.get("BFIT_SYNTHETIC_DSN"),"isolated CI only")
class PrivateHistoryRestore(unittest.TestCase):
    def test_all_scope_restore(self):
        keys={p:secrets.token_bytes(32) for p in ("append","receipt","export","restore")}
        rows=[[k,compact({"history":[]})] for k in sorted(KEYS)]
        history=[rows];denials=0;seal=envelope()["validatorSeal"]
        with connect() as db,db.transaction(force_rollback=True):
            db.execute("SET LOCAL statement_timeout='10s'")
            for role in ("anon","authenticated","service_role"):db.execute("CREATE ROLE "+role+" NOLOGIN NOINHERIT NOBYPASSRLS")
            db.execute("CREATE SCHEMA extensions")
            db.execute("CREATE EXTENSION pgcrypto WITH SCHEMA extensions")
            db.execute("CREATE SCHEMA bfit_admission_fixture")
            db.execute("CREATE SCHEMA bfit_account")
            for name,source in (("qa_canonical_nine","bfit_admitted_qa_history_first_link-applied-20261210065910.sql"),("qa_delta_fingerprint","bfit_admitted_qa_history_increment-applied-20261210071819.sql")):
                db.execute(definition(source,name))
            install(db,trusted_clock=True,bind_receipt_authority=True,history_export=True,history_restore=True)
            now=db.execute("SELECT "+CLOCK+" t").fetchone()["t"]
            db.execute("INSERT INTO "+SCHEMA+".validator_state VALUES (true,%s)",(seal,))
            for p,k in keys.items():
                db.execute("INSERT INTO "+K+" VALUES (%s,%s,%s,%s,%s,%s,%s,false)",("fixture-export-"+p,p,k,seal,now-60000,now+120000,now+180000))
            for sub,account in ((A,X),(B,Y)):
                db.execute("INSERT INTO "+SCHEMA+".subject_state VALUES (%s,true,false,false,NULL,'authenticated')",(sub,))
                db.execute("INSERT INTO "+SCHEMA+".account_state VALUES (%s,%s,'active',3,true,2,3,0,1,%s)",(account,sub,raw_digest(rows)))
                db.execute("INSERT INTO "+SCHEMA+".anchor VALUES (%s,%s)",(account,Jsonb(dict(revision=1,digest=raw_digest(rows),rows=rows))))
            db.execute("INSERT INTO "+SCHEMA+".session_state VALUES (%s,%s,NULL),(%s,%s,NULL)",(S,A,B,B))
            base=dict(envelope(),subject=A,session=S,account=X,issuedAt=now-100,expiresAt=now+60000)
            def sign(p,e):
                if p=="append":t=issue(keys[p],e,e["issuedAt"],review=lambda _:True)
                else:
                    domain={"export":"bfit-fixture-history-export-v1","restore":"bfit-fixture-history-restore-v1","receipt":"bfit-fixture-hosted-retry-readback-v1"}[p]
                    raw=domain.encode("ascii")+b"\x00"+json.dumps(e,sort_keys=True,separators=(",",":"),ensure_ascii=True,allow_nan=False).encode("ascii")
                    t=dict(envelope=e,tag=hmac.new(keys[p],raw,hashlib.sha256).hexdigest())
                return dict(kid="fixture-export-"+p,ticket=t)
            def entry(name,args):
                db.execute("SET LOCAL ROLE "+ENTRY)
                try:return db.execute("SELECT "+SCHEMA+"."+name+"("+",".join(["%s"]*len(args))+") r",args).fetchone()["r"]
                finally:db.execute("RESET ROLE")
            for i,(family,_) in enumerate(rows):
                new=[[k,v] for k,v in rows];new[i][1]=compact({"history":["done"]})
                e=dict(base,intent="fixture-export-append-"+str(i),expectedRevision=i+1,baseDigest=raw_digest(rows),candidateDigest=raw_digest(new),scope=ALL_SCOPES[family])
                write=sign("append",e)
                self.assertEqual(entry("append_fixture",(Jsonb(write),X,e["intent"],i+1,compact(new)))["status"],"fixture-committed")
                rows=new;history.append(rows)
            digest=raw_digest(rows)
            device="55555555-5555-4555-8555-555555555555";other_device="66666666-6666-4666-8666-666666666666"
            observation="a"*64
            def make(op="preview",handle=None,dev=device,obs=observation,**changes):
                intent="fixture-restore-"+hashlib.sha256((op+":"+dev+":"+obs+":"+(handle or "-")).encode()).hexdigest()
                e=dict(base,intent=intent,expectedRevision=10,baseDigest=digest,candidateDigest=digest,scope="fixture-history-restore-v1",**{})
                e.update(changes)
                return sign("restore",e)
            def call(op="preview",handle=None,dev=device,obs=observation,account=X,explicit=None,ticket=None,rev=10):
                t=make(op,handle,dev,obs) if ticket is None else ticket
                return entry("restore_fixture",(Jsonb(t),account,rev,digest,dev,obs,op,handle,op!="preview" if explicit is None else explicit))
            def deny(**kw):
                nonlocal denials
                self.assertEqual(call(**kw),HOLD);denials+=1
            def preview():
                q=call()
                self.assertEqual(q["status"],"fixture-restore-preview")
                self.assertFalse(q["destinationVerified"]);self.assertFalse(q["restoreAuthorized"])
                self.assertEqual(q["recordCount"],9);self.assertNotIn("record",q)
                return q["reviewDigest"]
            def confirm(h):
                self.assertEqual(call("confirm",h),dict(status="fixture-restore-copy-reviewed",record=dict(revision=10,digest=digest,payload=compact(rows)),destinationVerified=False,localRecordsChanged=False,restoreAuthorized=False,applyAuthorized=False,trainingAuthorized=False,releaseAdmission=False))
            deny(op="confirm",handle="0"*64)
            deny(explicit=True);deny(account=Y);deny(rev=9);deny(ticket=write)
            deny(ticket=make(issuedAt=now-3000,expiresAt=now-1000))
            deny(ticket=make(issuedAt=now+30000,expiresAt=now+40000))
            h=preview();h2=preview();self.assertNotEqual(h,h2)
            deny(op="confirm",handle=h)
            deny(op="confirm",handle=h2,explicit=False)
            deny(op="confirm",handle=h2,dev=other_device)
            deny(op="confirm",handle=h2,obs="b"*64)
            deny(op="confirm",handle=h2,ticket=make("confirm",h2,session=B))
            deny(op="confirm",handle=h2,ticket=make())
            for statement,args in (
              ("UPDATE "+SCHEMA+".account_state SET consent_enabled=false WHERE account_id=%s",(X,)),
              ("UPDATE "+SCHEMA+".account_state SET epoch=4 WHERE account_id=%s",(X,)),
              ("UPDATE "+SCHEMA+".account_state SET lifecycle='paused' WHERE account_id=%s",(X,)),
              ("UPDATE "+SCHEMA+".account_state SET generation=1 WHERE account_id=%s",(X,)),
              ("DELETE FROM "+SCHEMA+".session_state WHERE session_id=%s",(S,)),
              ("UPDATE "+K+" SET revoked=true WHERE kid='fixture-export-restore'",()),
              ("UPDATE "+SCHEMA+".event SET fingerprint=repeat('0',64) WHERE account_id=%s AND revision=5",(X,)),
              ("UPDATE "+SCHEMA+".restore_review SET expires_at=0 WHERE account_id=%s",(X,))):
                with db.transaction(force_rollback=True):
                    db.execute(statement,args);deny(op="confirm",handle=h2)
            confirm(h2);deny(op="confirm",handle=h2)
            h3=preview()
            self.assertEqual(call("cancel",h3),dict(status="fixture-restore-cancelled",releaseAdmission=False))
            deny(op="confirm",handle=h3)
            for role,statement in [(r,"SELECT "+SCHEMA+".restore_fixture(NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL)") for r in ("anon","authenticated","service_role")]+[(ENTRY,"SELECT * FROM "+SCHEMA+".restore_review")]:
                with self.assertRaises(InsufficientPrivilege):
                    with db.transaction():
                        db.execute("SET LOCAL ROLE "+role);db.execute(statement)
                denials+=1
            self.assertEqual(db.execute("SELECT count(*) n FROM "+SCHEMA+".event").fetchone()["n"],9)
            for n,r in enumerate(history,1):self.assertEqual(db.execute("SELECT "+SCHEMA+".recover(%s,%s) r",(X,n)).fetchone()["r"],compact(r))
            self.assertEqual(db.execute("SELECT "+SCHEMA+".recover(%s,1) r",(Y,)).fetchone()["r"],compact(history[0]))
            self.assertEqual(denials,27)
        with connect() as db:self.assertIsNone(db.execute("SELECT to_regnamespace(%s) n",(SCHEMA,)).fetchone()["n"])
        print(json.dumps(dict(audit="private-history-restore-fixture",scopes=9,revisions=10,denials=denials,singleUse=True,deviceBound=True,historyUnchanged=True,localApplyAuthorized=False,rollback=True,hostedRestoreQualified=False,releaseAdmission=False)))
