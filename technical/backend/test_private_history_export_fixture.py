"""Local, rollback-only complete nine-family history export qualification."""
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
class PrivateHistoryExport(unittest.TestCase):
    def test_all_scope_export(self):
        keys={p:secrets.token_bytes(32) for p in ("append","receipt","export")}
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
            install(db,trusted_clock=True,bind_receipt_authority=True,history_export=True)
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
                    domain="bfit-fixture-history-export-v1" if p=="export" else "bfit-fixture-hosted-retry-readback-v1"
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
            e=dict(base,intent="fixture-history-export",expectedRevision=10,baseDigest=digest,candidateDigest=digest,scope="fixture-history-export-v1")
            t=sign("export",e)
            def export(ticket=t,account=X,revision=10,digest=digest,explicit=True):
                return entry("export_fixture",(Jsonb(ticket),account,revision,digest,explicit))
            def deny(**kw):
                nonlocal denials
                self.assertEqual(export(**kw),HOLD);denials+=1
            expected=dict(status="fixture-export-ready",format="bfit-fixture-training-history-v1",scope="synchronized-training-history-only",highWater=10,records=[dict(revision=n,digest=raw_digest(r),payload=compact(r)) for n,r in enumerate(history,1)],completeAccountExport=False,localRecordsChanged=False,restoreAuthorized=False,releaseAdmission=False)
            self.assertEqual(export(),expected)
            for kw in (dict(ticket=None),dict(ticket=write),dict(ticket=dict(t,kid="fixture-export-receipt")),dict(ticket=dict(t,ticket=dict(t["ticket"],tag="0"*64))),dict(account=Y),dict(revision=9),dict(digest="0"*64),dict(explicit=False),dict(explicit=None),dict(ticket=sign("export",dict(e,issuedAt=now-3000,expiresAt=now-1000))),dict(ticket=sign("export",dict(e,issuedAt=now+30000,expiresAt=now+40000))),dict(ticket=sign("export",dict(e,session=B))),dict(ticket=sign("export",dict(e,intent="fixture-other")))):
                deny(**kw)
            # A fresh, explicitly authorized export is allowed despite pause
            # and disabled sync. Old consent-lifecycle ticket is not accepted.
            db.execute("UPDATE "+SCHEMA+".account_state SET lifecycle='paused',consent_enabled=false,identity_revision=4,consent_revision=3,epoch=4 WHERE account_id=%s",(X,))
            paused=dict(e,identityRevision=4,consentRevision=3,epoch=4);pt=sign("export",paused)
            deny()
            self.assertEqual(export(ticket=pt),expected)
            for statement,args in (
              ("UPDATE "+SCHEMA+".account_state SET lifecycle='deletion-review' WHERE account_id=%s",(X,)),
              ("UPDATE "+SCHEMA+".account_state SET generation=1 WHERE account_id=%s",(X,)),
              ("UPDATE "+SCHEMA+".account_state SET digest=repeat('0',64) WHERE account_id=%s",(X,)),
              ("UPDATE "+SCHEMA+".session_state SET not_after=%s WHERE session_id=%s",(now-1,S)),
              ("DELETE FROM "+SCHEMA+".session_state WHERE session_id=%s",(S,)),
              ("UPDATE "+K+" SET revoked=true WHERE kid='fixture-export-export'",()),
              ("UPDATE "+SCHEMA+".event SET fingerprint=repeat('0',64) WHERE account_id=%s AND revision=5",(X,)),
              ("DELETE FROM "+SCHEMA+".event WHERE account_id=%s AND revision=5",(X,))):
                with db.transaction(force_rollback=True):
                    db.execute(statement,args);deny(ticket=pt)
                self.assertEqual(export(ticket=pt),expected)
            # No raw table access or direct export verifier access.
            for role,statement in [(r,"SELECT "+SCHEMA+".export_fixture(NULL,NULL,NULL,NULL,NULL)") for r in ("anon","authenticated","service_role")]+[(ENTRY,"SELECT body FROM "+SCHEMA+".anchor"),(ENTRY,"SELECT material FROM "+K)]:
                with self.assertRaises(InsufficientPrivilege):
                    with db.transaction():
                        db.execute("SET LOCAL ROLE "+role);db.execute(statement)
                denials+=1
            self.assertEqual(db.execute("SELECT count(*) n FROM "+SCHEMA+".event").fetchone()["n"],9)
            self.assertEqual(db.execute("SELECT "+SCHEMA+".recover(%s,1) r",(Y,)).fetchone()["r"],compact(history[0]))
            self.assertEqual(denials,27)
        with connect() as db:self.assertIsNone(db.execute("SELECT to_regnamespace(%s) n",(SCHEMA,)).fetchone()["n"])
        print(json.dumps(dict(audit="private-history-export-fixture",scopes=9,revisions=10,denials=denials,pausedExport=True,distinctPurpose=True,historyUnchanged=True,partialExportDenied=True,rollback=True,hostedExportQualified=False,releaseAdmission=False)))
