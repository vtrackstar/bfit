"""Actual two-connection private transaction and revocation races.
Disposable local CI only; committed fixtures are explicitly removed.
Synthetic clocks do not qualify provider time or hosted pooler behavior.
"""
import os,json,secrets,hmac,hashlib,unittest,time
from concurrent.futures import ThreadPoolExecutor
from queue import Queue
from psycopg import sql
from psycopg.types.json import Jsonb
from .store import connect
from .private_service_connection_fixture import LOGIN,connect_private,invoke,check_boundary
from .rotated_private_transaction_fixture import install
from .test_private_session_fence_fixture import SCHEMA,OWNER,ENTRY,A,B,S,X,Y
from .test_all_scope_delta_transport_candidate import compact,definition
from .test_hosted_increment_admission_ticket import envelope
from .hosted_increment_admission_ticket import issue
from .nine_family_server_preflight import KEYS,raw_digest
from .increment_nine_durable import ALL_SCOPES

K="bfit_key_rotation_fixture.keyring"
HOLD=dict(status="review-required",releaseAdmission=False)
@unittest.skipUnless(os.environ.get("CI")=="true" and os.environ.get("BFIT_SYNTHETIC_DSN"),"local CI only")
class PrivateConcurrentFences(unittest.TestCase):
    def test_competing_writes_and_revocation(self):
        password=secrets.token_urlsafe(40)
        keys={kid:secrets.token_bytes(32) for kid in ("fixture-write-old","fixture-write-new","fixture-read-new")}
        roles=("anon","authenticated","service_role","bfit_fixture_key_owner","bfit_fixture_key_entry",OWNER,ENTRY,LOGIN)
        schemas=("extensions","bfit_admission_fixture","bfit_account","bfit_key_rotation_fixture",SCHEMA)
        seed=[[k,compact({"history":[]})] for k in sorted(KEYS)]
        seal=envelope()["validatorSeal"]
        def changed(rows,i,label):
            new=[[k,v] for k,v in rows];new[i][1]=compact({"history":[label]});return new
        first=changed(seed,0,"first");competing=changed(seed,1,"competing");rival=changed(seed,2,"rival")
        second=changed(first,1,"second");third=changed(second,2,"third")
        def make(rows,new,i,rev,intent,account=X,subject=A,session=S,kid="fixture-write-old",purpose="append"):
            e=dict(envelope(),subject=subject,session=session,account=account,intent=intent,expectedRevision=rev,baseDigest=raw_digest(rows),candidateDigest=raw_digest(new),scope=ALL_SCOPES[rows[i][0]],validatorSeal=seal,issuedAt=1000,expiresAt=3000)
            if purpose=="append":t=issue(keys[kid],e,1001,review=lambda _:True)
            else:
                raw=b"bfit-fixture-hosted-retry-readback-v1\x00"+json.dumps(e,sort_keys=True,separators=(",",":"),ensure_ascii=True,allow_nan=False).encode("ascii")
                t=dict(envelope=e,tag=hmac.new(keys[kid],raw,hashlib.sha256).hexdigest())
            return dict(kid=kid,ticket=t)
        def append_args(t,new):
            e=t["ticket"]["envelope"]
            return dict(ticket=t,account=e["account"],intent=e["intent"],revision=e["expectedRevision"],payload_or_digest=compact(new),now=1001,final_now=1002)
        def receipt_args(t):
            e=t["ticket"]["envelope"]
            return dict(ticket=t,account=e["account"],intent=e["intent"],revision=e["expectedRevision"]+1,payload_or_digest=e["candidateDigest"],now=1001)
        def held_append(db,t,new):
            a=append_args(t,new)
            db.execute("SET LOCAL statement_timeout='8s'")
            db.execute("SET LOCAL lock_timeout='5s'")
            check_boundary(db)
            return db.execute("SELECT "+SCHEMA+".append_fixture(%s,%s,%s,%s,%s,%s,%s) r",(Jsonb(a["ticket"]),a["account"],a["intent"],a["revision"],a["payload_or_digest"],a["now"],a["final_now"])).fetchone()["r"]
        def private_job(q,t,new):
            with connect_private(password) as db:
                q.put(db.info.backend_pid)
                return invoke(db,"append",**append_args(t,new))
        def admin_job(q,statement,args):
            with connect() as db,db.transaction():
                db.execute("SET LOCAL statement_timeout='8s'")
                db.execute("SET LOCAL lock_timeout='5s'")
                q.put(db.info.backend_pid)
                return db.execute(statement,args).rowcount
        def blocked(admin,pid,blocker):
            deadline=time.monotonic()+2.5
            while time.monotonic()<deadline:
                if blocker in admin.execute("SELECT pg_blocking_pids(%s) p",(pid,)).fetchone()["p"]:return
                time.sleep(.02)
            self.fail("expected real transaction lock was not observed")
        setup=False;denials=0;observed_locks=0
        with connect() as admin:
            self.assertFalse(admin.execute("SELECT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=ANY(%s)) n",(list(roles),)).fetchone()["n"])
            self.assertFalse(admin.execute("SELECT EXISTS(SELECT 1 FROM pg_namespace WHERE nspname=ANY(%s)) n",(list(schemas),)).fetchone()["n"])
            self.assertFalse(admin.execute("SELECT EXISTS(SELECT 1 FROM pg_extension WHERE extname='pgcrypto') n").fetchone()["n"])
            try:
                with admin.transaction():
                    for role in roles[:3]:admin.execute(sql.SQL("CREATE ROLE {} NOLOGIN NOINHERIT NOBYPASSRLS").format(sql.Identifier(role)))
                    admin.execute("CREATE SCHEMA extensions")
                    admin.execute("CREATE EXTENSION pgcrypto WITH SCHEMA extensions")
                    admin.execute("CREATE SCHEMA bfit_admission_fixture")
                    admin.execute("CREATE SCHEMA bfit_account")
                    for name,source in (("qa_canonical_nine","bfit_admitted_qa_history_first_link-applied-20261210065910.sql"),("qa_delta_fingerprint","bfit_admitted_qa_history_increment-applied-20261210071819.sql")):
                        admin.execute(definition(source,name))
                    install(admin)
                    admin.execute(sql.SQL("CREATE ROLE {} LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 2 PASSWORD {}").format(sql.Identifier(LOGIN),sql.Literal(password)))
                    for setting,value in (("log_statement","none"),("log_parameter_max_length","0"),("log_parameter_max_length_on_error","0")):
                        admin.execute(sql.SQL("ALTER ROLE {} SET {} TO {}").format(sql.Identifier(LOGIN),sql.Identifier(setting),sql.Literal(value)))
                    admin.execute("GRANT USAGE ON SCHEMA "+SCHEMA+" TO "+LOGIN)
                    admin.execute("GRANT EXECUTE ON FUNCTION "+SCHEMA+".append_fixture(jsonb,uuid,text,bigint,text,bigint,bigint),"+SCHEMA+".receipt_fixture(jsonb,uuid,text,bigint,text,bigint) TO "+LOGIN)
                    admin.execute("INSERT INTO "+SCHEMA+".validator_state VALUES (true,%s)",(seal,))
                    for kid,key in keys.items():
                        admin.execute("INSERT INTO "+K+" VALUES (%s,%s,%s,%s,500,3500,4000,false)",(kid,"append" if "write" in kid else "receipt",key,seal))
                    for sub,account in ((A,X),(B,Y)):
                        admin.execute("INSERT INTO "+SCHEMA+".subject_state VALUES (%s,true,false,false,NULL,'authenticated')",(sub,))
                        admin.execute("INSERT INTO "+SCHEMA+".account_state VALUES (%s,%s,'active',3,true,2,3,0,1,%s)",(account,sub,raw_digest(seed)))
                        admin.execute("INSERT INTO "+SCHEMA+".anchor VALUES (%s,%s)",(account,Jsonb(dict(revision=1,digest=raw_digest(seed),rows=seed))))
                    admin.execute("INSERT INTO "+SCHEMA+".session_state VALUES (%s,%s,NULL),(%s,%s,NULL)",(S,A,B,B))
                setup=True
                t1=make(seed,first,0,1,"fixture-race-first")
                rival_t=make(seed,rival,2,1,"fixture-race-rival",Y,B,B)
                loser=make(seed,competing,1,1,"fixture-race-loser")
                t2=make(first,second,1,2,"fixture-race-second")
                old_t=make(second,third,2,3,"fixture-race-old")
                new_t=make(second,third,2,3,"fixture-race-new",kid="fixture-write-new")
                receipt=make(seed,first,0,1,"fixture-race-first",kid="fixture-read-new",purpose="receipt")
                with ThreadPoolExecutor(max_workers=2) as pool,connect_private(password) as winner:
                    with winner.transaction():
                        self.assertEqual(held_append(winner,t1,first)["status"],"fixture-committed")
                        # Other owner must commit while winner is still uncommitted.
                        q=Queue()
                        self.assertEqual(pool.submit(private_job,q,rival_t,rival).result(timeout=5)["status"],"fixture-committed")
                        q=Queue();f=pool.submit(private_job,q,loser,competing)
                        blocked(admin,q.get(timeout=3),winner.info.backend_pid);observed_locks+=1
                    self.assertEqual(f.result(timeout=5),HOLD);denials+=1
                    with winner.transaction():
                        self.assertEqual(held_append(winner,t2,second)["status"],"fixture-committed")
                        q=Queue();f=pool.submit(admin_job,q,"UPDATE "+K+" SET revoked=true WHERE kid=%s",("fixture-write-old",))
                        blocked(admin,q.get(timeout=3),winner.info.backend_pid);observed_locks+=1
                    self.assertEqual(f.result(timeout=5),1)
                    self.assertEqual(invoke(winner,"append",**append_args(old_t,third)),HOLD);denials+=1
                    self.assertEqual(invoke(winner,"receipt",**receipt_args(receipt))["status"],"fixture-replay-noop")
                    # Consent revocation commits before a waiting writer may inspect it.
                    with connect() as controller:
                        with controller.transaction():
                            controller.execute("UPDATE "+SCHEMA+".account_state SET consent_enabled=false WHERE account_id=%s",(X,))
                            q=Queue();f=pool.submit(private_job,q,new_t,third)
                            blocked(admin,q.get(timeout=3),controller.info.backend_pid);observed_locks+=1
                        self.assertEqual(f.result(timeout=5),HOLD);denials+=1
                        controller.execute("UPDATE "+SCHEMA+".account_state SET consent_enabled=true WHERE account_id=%s",(X,))
                        # Same for session removal; no stale authority after the lock releases.
                        with controller.transaction():
                            controller.execute("DELETE FROM "+SCHEMA+".session_state WHERE session_id=%s",(S,))
                            q=Queue();f=pool.submit(private_job,q,new_t,third)
                            blocked(admin,q.get(timeout=3),controller.info.backend_pid);observed_locks+=1
                        self.assertEqual(f.result(timeout=5),HOLD);denials+=1
                        controller.execute("INSERT INTO "+SCHEMA+".session_state VALUES (%s,%s,NULL)",(S,A))
                    self.assertEqual(invoke(winner,"append",**append_args(new_t,third))["status"],"fixture-committed")
                    self.assertEqual(invoke(winner,"append",**append_args(new_t,third)),HOLD);denials+=1
                self.assertEqual(admin.execute("SELECT count(*) n FROM "+SCHEMA+".event").fetchone()["n"],4)
                for account,n,rows in ((X,1,seed),(X,2,first),(X,3,second),(X,4,third),(Y,2,rival)):
                    self.assertEqual(admin.execute("SELECT "+SCHEMA+".recover(%s,%s) r",(account,n)).fetchone()["r"],compact(rows))
            finally:
                if setup:
                    with admin.transaction():
                        for schema in (SCHEMA,"bfit_account","bfit_key_rotation_fixture","bfit_admission_fixture"):admin.execute("DROP SCHEMA "+schema+" CASCADE")
                        admin.execute("DROP EXTENSION pgcrypto")
                        admin.execute("DROP SCHEMA extensions")
                        for role in reversed(roles):admin.execute(sql.SQL("DROP OWNED BY {}").format(sql.Identifier(role)))
                        for role in reversed(roles):admin.execute(sql.SQL("DROP ROLE {}").format(sql.Identifier(role)))
            self.assertFalse(admin.execute("SELECT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=ANY(%s)) n",(list(roles),)).fetchone()["n"])
        self.assertEqual(denials,5);self.assertEqual(observed_locks,4)
        print(json.dumps(dict(audit="private-concurrent-fences-fixture",denials=denials,observedLocks=observed_locks,independentOwnerProgress=True,competingWriteDenied=True,keyRevocationOrdered=True,consentRevocationOrdered=True,sessionRevocationOrdered=True,duplicateEffects=0,realRestrictedLogin=True,cleanedUp=True,hostedConcurrencyQualified=False,releaseAdmission=False)))
