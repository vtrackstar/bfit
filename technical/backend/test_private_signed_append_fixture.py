"""Private signed atomic append + historical readback, synthetic transport only."""
import copy,json,os,secrets,unittest
from psycopg.types.json import Jsonb
from psycopg.errors import InsufficientPrivilege
from .store import connect
from .hosted_increment_admission_ticket import issue
from .test_hosted_increment_admission_ticket import envelope
from .test_private_session_fence_fixture import ROOT,SCHEMA,OWNER,ENTRY,A,B,S,X,Y
from .test_all_scope_delta_transport_candidate import compact,definition
from .nine_family_server_preflight import KEYS,raw_digest
from .increment_nine_durable import ALL_SCOPES

@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN") and os.environ.get("CI")=="true","isolated CI database required")
class PrivateSignedAppend(unittest.TestCase):
    def test_all_scope_private_transaction(self):
        key=secrets.token_bytes(32);seal="c"*64
        seed=[[k,compact({"note":"start 🏃 café","history":[]})] for k in sorted(KEYS)]
        rows=copy.deepcopy(seed);history=[compact(seed)];denials=0
        with connect() as db,db.transaction(force_rollback=True):
            db.execute("SET LOCAL statement_timeout='10s'")
            db.execute("SET LOCAL lock_timeout='5s'")
            for role in ("anon","authenticated","service_role"):
                db.execute("CREATE ROLE "+role+" NOLOGIN NOINHERIT NOBYPASSRLS")
            db.execute("CREATE SCHEMA extensions")
            db.execute("CREATE EXTENSION pgcrypto WITH SCHEMA extensions")
            db.execute("CREATE SCHEMA bfit_admission_fixture")
            db.execute("CREATE SCHEMA bfit_account")
            for name,source in (("qa_canonical_nine","bfit_admitted_qa_history_first_link-applied-20261210065910.sql"),("qa_delta_fingerprint","bfit_admitted_qa_history_increment-applied-20261210071819.sql")):
                db.execute(definition(source,name))
            for file in ("sql_admission_ticket_fixture.sql","private_session_fence_fixture.sql","all_scope_delta_transport_candidate.sql","private_signed_append_fixture.sql"):
                db.execute((ROOT/"candidates"/file).read_text())
            db.execute("INSERT INTO "+SCHEMA+".key_slot VALUES (true,%s,%s)",(key,seal))
            for sub,account in ((A,X),(B,Y)):
                db.execute("INSERT INTO "+SCHEMA+".subject_state VALUES (%s,true,false,false,NULL,'authenticated')",(sub,))
                db.execute("INSERT INTO "+SCHEMA+".account_state VALUES (%s,%s,'active',3,true,2,3,0,1,%s)",(account,sub,raw_digest(seed)))
                db.execute("INSERT INTO "+SCHEMA+".anchor VALUES (%s,%s)",(account,Jsonb(dict(revision=1,digest=raw_digest(seed),rows=seed))))
            db.execute("INSERT INTO "+SCHEMA+".session_state VALUES (%s,%s,NULL)",(S,A))
            def call(t,rev,intent,payload,now=1001,final_now=1002,account=X):
                db.execute("SET LOCAL ROLE "+ENTRY)
                try:
                    return db.execute("SELECT "+SCHEMA+".append_fixture(%s,%s,%s,%s,%s,%s,%s) r",(Jsonb(t),account,intent,rev,payload,now,final_now)).fetchone()["r"]
                finally:db.execute("RESET ROLE")
            def state():
                return db.execute("SELECT revision,digest FROM "+SCHEMA+".account_state WHERE account_id=%s",(X,)).fetchone()
            def count():
                return db.execute("SELECT count(*) n FROM "+SCHEMA+".event").fetchone()["n"]
            def read(account,rev):
                return db.execute("SELECT "+SCHEMA+".recover(%s,%s) raw",(account,rev)).fetchone()["raw"]
            for i,(family,_) in enumerate(seed):
                rev=i+1;new=copy.deepcopy(rows)
                new[i][1]=compact({"note":"start 🏃 café","history":["done"]})
                intent="fixture-private-append-"+str(rev)
                e=dict(envelope(),subject=A,session=S,account=X,intent=intent,expectedRevision=rev,baseDigest=raw_digest(rows),candidateDigest=raw_digest(new),scope=ALL_SCOPES[family],validatorSeal=seal)
                ticket=issue(key,e,1001,review=lambda _:True);payload=compact(new)
                old_state=state();old_count=count()
                def deny(t=ticket,p=payload,final=1002,account=X):
                    nonlocal denials
                    self.assertEqual(call(t,rev,intent,p,final_now=final,account=account),dict(status="review-required",releaseAdmission=False))
                    self.assertEqual(state(),old_state);self.assertEqual(count(),old_count)
                    denials+=1
                deny(t=None);deny(t=dict(ticket,tag="0"*64));deny(final=2000);deny(account=Y)
                other=next(s for s in ALL_SCOPES.values() if s!=e["scope"])
                deny(t=issue(key,dict(e,scope=other),1001,review=lambda _:True))
                multi=copy.deepcopy(new);multi[(i+1)%9][1]=compact({"history":["unexpected"]})
                deny(t=issue(key,dict(e,candidateDigest=raw_digest(multi)),1001,review=lambda _:True),p=compact(multi))
                self.assertEqual(call(ticket,rev,intent,payload),dict(status="fixture-committed",revision=rev+1,digest=e["candidateDigest"],releaseAdmission=False))
                old_state=state();old_count=count()
                deny() # no second mutation; exact retry receipt is a separate gate
                rows=new;history.append(payload)
                self.assertEqual(count(),rev)
                for n,raw in enumerate(history,1):self.assertEqual(read(X,n),raw)
                self.assertEqual(read(Y,1),compact(seed))
            for role in ("anon","authenticated","service_role",ENTRY):
                with self.assertRaises(InsufficientPrivilege):
                    with db.transaction():
                        db.execute("SET LOCAL ROLE "+role)
                        db.execute("SELECT "+SCHEMA+".recover(NULL,NULL)")
                denials+=1
            for role in ("anon","authenticated","service_role"):
                with self.assertRaises(InsufficientPrivilege):
                    with db.transaction():
                        db.execute("SET LOCAL ROLE "+role)
                        db.execute("SELECT "+SCHEMA+".append_fixture(NULL,NULL,NULL,NULL,NULL,NULL,NULL)")
                denials+=1
            self.assertEqual(denials,70)
        with connect() as db:
            self.assertIsNone(db.execute("SELECT to_regnamespace(%s) n",(SCHEMA,)).fetchone()["n"])
        print(json.dumps(dict(audit="private-signed-all-scope-append-fixture",scopes=9,transitions=9,recoveredRevisions=10,denials=denials,rivalPreserved=True,finalExpiryRollback=True,privateEntryOnly=True,rollback=True,actualNativeOrigin=False,hostedWriteEnabled=False,releaseAdmission=False)))
