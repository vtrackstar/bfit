"""Database-owned clock at both authorization fences, local PG17 only."""
import os,json,secrets,hmac,hashlib,unittest
from psycopg.types.json import Jsonb
from psycopg.errors import UndefinedFunction,InsufficientPrivilege
from .store import connect
from .rotated_private_transaction_fixture import install,CLOCK
from .test_private_session_fence_fixture import SCHEMA,ENTRY,A,S,X
from .test_all_scope_delta_transport_candidate import compact,definition
from .test_hosted_increment_admission_ticket import envelope
from .hosted_increment_admission_ticket import issue
from .nine_family_server_preflight import KEYS,raw_digest
from .increment_nine_durable import ALL_SCOPES

K="bfit_key_rotation_fixture.keyring"
HOLD=dict(status="review-required",releaseAdmission=False)
@unittest.skipUnless(os.environ.get("CI")=="true" and os.environ.get("BFIT_SYNTHETIC_DSN"),"local CI only")
class TrustedPrivateClock(unittest.TestCase):
    def test_actual_database_time(self):
        keys={p:secrets.token_bytes(32) for p in ("append","receipt")}
        seed=[[k,compact({"history":[]})] for k in sorted(KEYS)]
        new=[[k,v] for k,v in seed];new[0][1]=compact({"history":["done"]})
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
            install(db,trusted_clock=True)
            def now():return db.execute("SELECT "+CLOCK+" t").fetchone()["t"]
            initial=now()
            db.execute("INSERT INTO "+SCHEMA+".validator_state VALUES (true,%s)",(seal,))
            for p,k in keys.items():
                db.execute("INSERT INTO "+K+" VALUES (%s,%s,%s,%s,%s,%s,%s,false)",("fixture-clock-"+p,p,k,seal,initial-60000,initial+120000,initial+180000))
            db.execute("INSERT INTO "+SCHEMA+".subject_state VALUES (%s,true,false,false,NULL,'authenticated')",(A,))
            db.execute("INSERT INTO "+SCHEMA+".account_state VALUES (%s,%s,'active',3,true,2,3,0,1,%s)",(X,A,raw_digest(seed)))
            db.execute("INSERT INTO "+SCHEMA+".anchor VALUES (%s,%s)",(X,Jsonb(dict(revision=1,digest=raw_digest(seed),rows=seed))))
            db.execute("INSERT INTO "+SCHEMA+".session_state VALUES (%s,%s,NULL)",(S,A))
            base=dict(envelope(),subject=A,session=S,account=X,intent="fixture-trusted-clock",expectedRevision=1,baseDigest=raw_digest(seed),candidateDigest=raw_digest(new),scope=ALL_SCOPES[seed[0][0]],validatorSeal=seal)
            def ticket(p,start,end):
                e=dict(base,issuedAt=start,expiresAt=end)
                if p=="append":t=issue(keys[p],e,start,review=lambda _:True)
                else:
                    raw=b"bfit-fixture-hosted-retry-readback-v1\x00"+json.dumps(e,sort_keys=True,separators=(",",":"),ensure_ascii=True,allow_nan=False).encode("ascii")
                    t=dict(envelope=e,tag=hmac.new(keys[p],raw,hashlib.sha256).hexdigest())
                return dict(kid="fixture-clock-"+p,ticket=t)
            def call(name,args):
                db.execute("SET LOCAL ROLE "+ENTRY)
                try:return db.execute("SELECT "+SCHEMA+"."+name+"("+",".join(["%s"]*len(args))+") r",args).fetchone()["r"]
                finally:db.execute("RESET ROLE")
            def append(t):return call("append_fixture",(Jsonb(t),X,base["intent"],1,compact(new)))
            def receipt(t):return call("receipt_fixture",(Jsonb(t),X,base["intent"],2,base["candidateDigest"]))
            def count():return db.execute("SELECT count(*) n FROM "+SCHEMA+".event").fetchone()["n"]
            t=now()
            for v in (append(ticket("append",t-3000,t-1000)),append(ticket("append",t+30000,t+40000)),receipt(ticket("receipt",t-100,t+30000))):
                self.assertEqual(v,HOLD);denials+=1
            self.assertEqual(count(),0)
            # Prove execution reached INSERT, but the second authorization fence
            # rolls it back after actual database time exceeds expiry. Sequence
            # increments are deliberately not rolled back in subtransactions.
            db.execute("CREATE SEQUENCE "+SCHEMA+".clock_probe")
            db.execute("GRANT USAGE ON SEQUENCE "+SCHEMA+".clock_probe TO bfit_fixture_session_owner")
            db.execute("CREATE FUNCTION "+SCHEMA+".clock_delay() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$ BEGIN PERFORM nextval('"+SCHEMA+".clock_probe'::regclass); PERFORM pg_sleep(2.5); RETURN NEW; END; $$")
            db.execute("CREATE TRIGGER clock_delay BEFORE INSERT ON "+SCHEMA+".event FOR EACH ROW EXECUTE FUNCTION "+SCHEMA+".clock_delay()")
            t=now();self.assertEqual(append(ticket("append",t-20,t+2000)),HOLD);denials+=1
            self.assertTrue(db.execute("SELECT is_called FROM "+SCHEMA+".clock_probe").fetchone()["is_called"])
            self.assertGreaterEqual(now(),t+2000)
            self.assertEqual(count(),0)
            self.assertEqual(db.execute("SELECT revision FROM "+SCHEMA+".account_state WHERE account_id=%s",(X,)).fetchone()["revision"],1)
            db.execute("DROP TRIGGER clock_delay ON "+SCHEMA+".event")
            t=now();self.assertEqual(append(ticket("append",t-100,t+30000))["status"],"fixture-committed")
            t=now();r=ticket("receipt",t-100,t+30000)
            want=dict(status="fixture-replay-noop",revision=2,digest=base["candidateDigest"],releaseAdmission=False)
            self.assertEqual(receipt(r),want)
            self.assertEqual(receipt(ticket("receipt",t-3000,t-1000)),HOLD);denials+=1
            self.assertEqual(receipt(ticket("receipt",t+30000,t+40000)),HOLD);denials+=1
            with db.transaction(force_rollback=True):
                db.execute("UPDATE "+SCHEMA+".session_state SET not_after=%s WHERE session_id=%s",(now()-1,S))
                self.assertEqual(receipt(r),HOLD);denials+=1
            for sig in ("append_fixture(jsonb,uuid,text,bigint,text,bigint,bigint)","receipt_fixture(jsonb,uuid,text,bigint,text,bigint)"):
                self.assertIsNone(db.execute("SELECT to_regprocedure(%s) n",(SCHEMA+"."+sig,)).fetchone()["n"]);denials+=1
            self.assertEqual(receipt(r),want);self.assertEqual(count(),1)
            self.assertEqual(denials,9)
        with connect() as db:self.assertIsNone(db.execute("SELECT to_regnamespace(%s) n",(SCHEMA,)).fetchone()["n"])
        print(json.dumps(dict(audit="trusted-private-clock-fixture",denials=denials,databaseClock=True,callerClockRemoved=True,actualExpiryRollback=True,insertReached=True,duplicateEffects=0,rollback=True,hostedClockQualified=False,releaseAdmission=False)))
