"""Retry acknowledgement cannot cross a changed account consent lifecycle.
Local PG17 fixture only. Ordinary history export is a separate operation.
"""
import os,json,secrets,hmac,hashlib,unittest
from psycopg.types.json import Jsonb
from psycopg.errors import InsufficientPrivilege
from .store import connect
from .rotated_private_transaction_fixture import install,CLOCK
from .test_private_session_fence_fixture import SCHEMA,ENTRY,A,B,S,X
from .test_all_scope_delta_transport_candidate import compact,definition
from .test_hosted_increment_admission_ticket import envelope
from .hosted_increment_admission_ticket import issue
from .nine_family_server_preflight import KEYS,raw_digest
from .increment_nine_durable import ALL_SCOPES

K="bfit_key_rotation_fixture.keyring"
HOLD=dict(status="review-required",releaseAdmission=False)

@unittest.skipUnless(os.environ.get("CI")=="true" and os.environ.get("BFIT_SYNTHETIC_DSN"),"isolated CI only")
class ReceiptConsentEpoch(unittest.TestCase):
    def test_bound_retry_across_authority_change(self):
        keys={p:secrets.token_bytes(32) for p in ("append","receipt")}
        old=[[k,compact({"history":[]})] for k in sorted(KEYS)]
        first=[[k,v] for k,v in old];first[0][1]=compact({"history":["first"]})
        second=[[k,v] for k,v in first];second[1][1]=compact({"history":["second"]})
        seal=envelope()["validatorSeal"];denials=0
        with connect() as db,db.transaction(force_rollback=True):
            db.execute("SET LOCAL statement_timeout='10s'")
            for role in ("anon","authenticated","service_role"):db.execute("CREATE ROLE "+role+" NOLOGIN NOINHERIT NOBYPASSRLS")
            db.execute("CREATE SCHEMA extensions")
            db.execute("CREATE EXTENSION pgcrypto WITH SCHEMA extensions")
            db.execute("CREATE SCHEMA bfit_admission_fixture")
            db.execute("CREATE SCHEMA bfit_account")
            for name,source in (("qa_canonical_nine","bfit_admitted_qa_history_first_link-applied-20261210065910.sql"),("qa_delta_fingerprint","bfit_admitted_qa_history_increment-applied-20261210071819.sql")):
                db.execute(definition(source,name))
            install(db,trusted_clock=True,bind_receipt_authority=True)
            now=db.execute("SELECT "+CLOCK+" t").fetchone()["t"]
            db.execute("INSERT INTO "+SCHEMA+".validator_state VALUES (true,%s)",(seal,))
            for purpose,key in keys.items():
                db.execute("INSERT INTO "+K+" VALUES (%s,%s,%s,%s,%s,%s,%s,false)",("fixture-epoch-"+purpose,purpose,key,seal,now-60000,now+120000,now+180000))
            db.execute("INSERT INTO "+SCHEMA+".subject_state VALUES (%s,true,false,false,NULL,'authenticated')",(A,))
            db.execute("INSERT INTO "+SCHEMA+".session_state VALUES (%s,%s,NULL),(%s,%s,NULL)",(S,A,B,A))
            db.execute("INSERT INTO "+SCHEMA+".account_state VALUES (%s,%s,'active',3,true,2,3,0,1,%s)",(X,A,raw_digest(old)))
            db.execute("INSERT INTO "+SCHEMA+".anchor VALUES (%s,%s)",(X,Jsonb(dict(revision=1,digest=raw_digest(old),rows=old))))
            e=dict(envelope(),subject=A,session=S,account=X,intent="fixture-epoch-first",expectedRevision=1,baseDigest=raw_digest(old),candidateDigest=raw_digest(first),scope=ALL_SCOPES[old[0][0]],issuedAt=now-100,expiresAt=now+60000)
            def sign(p,v):
                if p=="append":t=issue(keys[p],v,v["issuedAt"],review=lambda _:True)
                else:
                    raw=b"bfit-fixture-hosted-retry-readback-v1\x00"+json.dumps(v,sort_keys=True,separators=(",",":"),ensure_ascii=True,allow_nan=False).encode("ascii")
                    t=dict(envelope=v,tag=hmac.new(keys[p],raw,hashlib.sha256).hexdigest())
                return dict(kid="fixture-epoch-"+p,ticket=t)
            def entry(name,args):
                db.execute("SET LOCAL ROLE "+ENTRY)
                try:return db.execute("SELECT "+SCHEMA+"."+name+"("+",".join(["%s"]*len(args))+") r",args).fetchone()["r"]
                finally:db.execute("RESET ROLE")
            def append(v,rows):return entry("append_fixture",(Jsonb(sign("append",v)),X,v["intent"],v["expectedRevision"],compact(rows)))
            def receipt(v):return entry("receipt_fixture",(Jsonb(sign("receipt",v)),X,v["intent"],v["expectedRevision"]+1,v["candidateDigest"]))
            def deny(v):
                nonlocal denials
                self.assertEqual(receipt(v),HOLD);denials+=1
            def want(v):return dict(status="fixture-replay-noop",revision=v["expectedRevision"]+1,digest=v["candidateDigest"],releaseAdmission=False)
            deny(e)
            self.assertEqual(append(e,first)["status"],"fixture-committed")
            self.assertEqual(receipt(e),want(e))
            # Same account and same authority, but a second valid login.
            self.assertEqual(receipt(dict(e,session=B)),want(e))
            for field,col,value in (("identityRevision","identity_revision",4),("consentRevision","consent_revision",3),("epoch","epoch",4)):
                with db.transaction(force_rollback=True):
                    db.execute("UPDATE "+SCHEMA+".account_state SET "+col+"=%s WHERE account_id=%s",(value,X))
                    deny(e)
                    # Crucially this is a valid newly signed current-context
                    # receipt, not merely an old stale ticket.
                    deny(dict(e,**{field:value}))
                self.assertEqual(receipt(e),want(e))
            with db.transaction(force_rollback=True):
                db.execute("UPDATE "+SCHEMA+".account_state SET consent_enabled=false WHERE account_id=%s",(X,))
                deny(e)
            # Simulate real pause/resume/re-enable revision advancement.
            db.execute("UPDATE "+SCHEMA+".account_state SET identity_revision=6,consent_revision=5,epoch=6,consent_enabled=true WHERE account_id=%s",(X,))
            fresh=dict(e,identityRevision=6,consentRevision=5,epoch=6,session=B)
            deny(e);deny(fresh)
            v=dict(fresh,intent="fixture-epoch-second",expectedRevision=2,baseDigest=raw_digest(first),candidateDigest=raw_digest(second),scope=ALL_SCOPES[first[1][0]])
            self.assertEqual(append(v,second)["status"],"fixture-committed")
            self.assertEqual(receipt(v),want(v))
            deny(fresh)
            self.assertEqual(db.execute("SELECT count(*) n FROM "+SCHEMA+".event").fetchone()["n"],2)
            for rev,rows in enumerate((old,first,second),1):
                self.assertEqual(db.execute("SELECT "+SCHEMA+".recover(%s,%s) r",(X,rev)).fetchone()["r"],compact(rows))
            for stmt in ("UPDATE "+SCHEMA+".event SET consent_epoch=6","SELECT subject,consent_epoch FROM "+SCHEMA+".event"):
                with self.assertRaises(InsufficientPrivilege):
                    with db.transaction():
                        db.execute("SET LOCAL ROLE "+ENTRY);db.execute(stmt)
                denials+=1
            self.assertEqual(denials,13)
        with connect() as db:self.assertIsNone(db.execute("SELECT to_regnamespace(%s) n",(SCHEMA,)).fetchone()["n"])
        print(json.dumps(dict(audit="receipt-consent-epoch-fixture",denials=denials,freshCrossEpochDenied=True,secondSessionSameEpoch=True,newLifecycleAppend=True,historyPreserved=True,rollback=True,releaseAdmission=False)))
