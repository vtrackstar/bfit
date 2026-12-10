"""Actual private SQL transaction with independent read/write rotation keys.
Synthetic local rows only; keyring and all history rolled back.
"""
import os,json,secrets,hmac,hashlib,unittest
from psycopg.types.json import Jsonb
from psycopg.errors import InsufficientPrivilege
from .store import connect
from .rotated_private_transaction_fixture import install
from .test_private_session_fence_fixture import ROOT,SCHEMA,ENTRY,A,B,S,X,Y
from .test_all_scope_delta_transport_candidate import compact,definition
from .test_hosted_increment_admission_ticket import envelope
from .hosted_increment_admission_ticket import issue
from .nine_family_server_preflight import KEYS,raw_digest
from .increment_nine_durable import ALL_SCOPES

K="bfit_key_rotation_fixture.keyring"
@unittest.skipUnless(os.environ.get("CI")=="true" and os.environ.get("BFIT_SYNTHETIC_DSN"),"local CI only")
class RotatedPrivateTransaction(unittest.TestCase):
    def test_rotated_append_and_receipt(self):
        keys={kid:secrets.token_bytes(32) for kid in ("fixture-write-old","fixture-write-new","fixture-read-old","fixture-read-new")}
        rows=[[k,compact({"history":[]})] for k in sorted(KEYS)]
        seed=compact(rows);denials=0;receipts=[]
        with connect() as db,db.transaction(force_rollback=True):
            db.execute("SET LOCAL statement_timeout='10s'")
            db.execute("SET LOCAL lock_timeout='5s'")
            for role in ("anon","authenticated","service_role"):db.execute("CREATE ROLE "+role+" NOLOGIN NOINHERIT NOBYPASSRLS")
            db.execute("CREATE SCHEMA extensions")
            db.execute("CREATE EXTENSION pgcrypto WITH SCHEMA extensions")
            db.execute("CREATE SCHEMA bfit_admission_fixture")
            db.execute("CREATE SCHEMA bfit_account")
            for name,source in (("qa_canonical_nine","bfit_admitted_qa_history_first_link-applied-20261210065910.sql"),("qa_delta_fingerprint","bfit_admitted_qa_history_increment-applied-20261210071819.sql")):
                db.execute(definition(source,name))
            install(db)
            seal=envelope()["validatorSeal"]
            db.execute("INSERT INTO "+SCHEMA+".validator_state VALUES (true,%s)",(seal,))
            for kid,key in keys.items():
                times=(1000,1500,1800) if "old" in kid else (1500,3000,4000)
                db.execute("INSERT INTO "+K+" VALUES (%s,%s,%s,%s,%s,%s,%s,false)",(kid,"append" if "write" in kid else "receipt",key,seal,*times))
            for sub,account in ((A,X),(B,Y)):
                db.execute("INSERT INTO "+SCHEMA+".subject_state VALUES (%s,true,false,false,NULL,'authenticated')",(sub,))
                db.execute("INSERT INTO "+SCHEMA+".account_state VALUES (%s,%s,'active',3,true,2,3,0,1,%s)",(account,sub,raw_digest(rows)))
                db.execute("INSERT INTO "+SCHEMA+".anchor VALUES (%s,%s)",(account,Jsonb(dict(revision=1,digest=raw_digest(rows),rows=rows))))
            db.execute("INSERT INTO "+SCHEMA+".session_state VALUES (%s,%s,NULL)",(S,A))
            def wrap(kid,e,purpose):
                if purpose=="append":t=issue(keys[kid],e,e["issuedAt"],review=lambda _:True)
                else:
                    raw=b"bfit-fixture-hosted-retry-readback-v1\x00"+json.dumps(e,sort_keys=True,separators=(",",":"),ensure_ascii=True,allow_nan=False).encode("ascii")
                    t=dict(envelope=e,tag=hmac.new(keys[kid],raw,hashlib.sha256).hexdigest())
                return dict(kid=kid,ticket=t)
            def call(name,args):
                db.execute("SET LOCAL ROLE "+ENTRY)
                try:return db.execute("SELECT "+SCHEMA+"."+name+"("+",".join(["%s"]*len(args))+") r",args).fetchone()["r"]
                finally:db.execute("RESET ROLE")
            def count():return db.execute("SELECT count(*) n FROM "+SCHEMA+".event").fetchone()["n"]
            hold=dict(status="review-required",releaseAdmission=False)
            for i,(family,_) in enumerate(rows):
                rev=i+1;new=[[k,v] for k,v in rows];new[i][1]=compact({"history":["done"]})
                payload=compact(new);intent="fixture-rotation-"+str(rev)
                base=dict(envelope(),subject=A,session=S,account=X,intent=intent,expectedRevision=rev,baseDigest=raw_digest(rows),candidateDigest=raw_digest(new),scope=ALL_SCOPES[family])
                e=dict(base,issuedAt=1100 if i==0 else 1600,expiresAt=1700 if i==0 else 2200)
                kid="fixture-write-old" if i==0 else "fixture-write-new";t=wrap(kid,e,"append")
                moment=1500 if i==0 else 1600
                r=dict(base,issuedAt=2300,expiresAt=2800);rt=wrap("fixture-read-new",r,"receipt")
                def append(t=t,now=moment,final=moment+1):return call("append_fixture",(Jsonb(t),X,intent,rev,payload,now,final))
                def receipt(t=rt,now=2300):return call("receipt_fixture",(Jsonb(t),X,intent,rev+1,r["candidateDigest"],now))
                for v in (append(dict(t,kid="fixture-read-new")),append(final=e["expiresAt"]),receipt(),append(rt,now=2300,final=2301)):
                    self.assertEqual(v,hold);denials+=1
                with db.transaction(force_rollback=True):
                    db.execute("UPDATE "+K+" SET revoked=true WHERE kid=%s",(kid,))
                    self.assertEqual(append(),hold);denials+=1
                self.assertEqual(count(),rev-1)
                self.assertEqual(append(),dict(status="fixture-committed",revision=rev+1,digest=r["candidateDigest"],releaseAdmission=False))
                want=dict(status="fixture-replay-noop",revision=rev+1,digest=r["candidateDigest"],releaseAdmission=False)
                self.assertEqual(receipt(),want)
                self.assertEqual(receipt(),want)
                self.assertEqual(receipt(t,now=moment),hold);denials+=1
                with db.transaction(force_rollback=True):
                    db.execute("UPDATE "+K+" SET revoked=true WHERE kid='fixture-read-new'")
                    self.assertEqual(receipt(),hold);denials+=1
                self.assertEqual(receipt(),want)
                self.assertEqual(count(),rev)
                receipts.append((rt,rev+1,intent,r["candidateDigest"],want))
                rows=new
                if i==0:db.execute("UPDATE "+K+" SET revoked=true WHERE kid='fixture-write-old'")
            for t,rev,intent,digest,want in receipts:
                self.assertEqual(call("receipt_fixture",(Jsonb(t),X,intent,rev,digest,2300)),want)
            self.assertEqual(db.execute("SELECT "+SCHEMA+".recover(%s,1) r",(Y,)).fetchone()["r"],seed)
            self.assertEqual(db.execute("SELECT "+SCHEMA+".recover(%s,10) r",(X,)).fetchone()["r"],compact(rows))
            for stmt in ("SELECT material FROM "+K,"SELECT "+SCHEMA+".check_session(NULL,NULL,NULL,NULL,NULL,NULL,NULL)","SELECT bfit_key_rotation_fixture.check_key(NULL,NULL,NULL,NULL)"):
                with self.assertRaises(InsufficientPrivilege):
                    with db.transaction():
                        db.execute("SET LOCAL ROLE "+ENTRY)
                        db.execute(stmt)
                denials+=1
            self.assertEqual(denials,66)
        with connect() as db:
            self.assertIsNone(db.execute("SELECT to_regnamespace(%s) n",(SCHEMA,)).fetchone()["n"])
            self.assertIsNone(db.execute("SELECT to_regnamespace('bfit_key_rotation_fixture') n").fetchone()["n"])
        print(json.dumps(dict(audit="rotated-private-transaction-fixture",scopes=9,transitions=9,receipts=9,denials=denials,oldWriteRevoked=True,readAfterRotation=True,duplicateEffects=0,rollback=True,hostedKeysProvisioned=False,releaseAdmission=False)))
