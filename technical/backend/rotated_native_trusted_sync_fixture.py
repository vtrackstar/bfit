"""CI-only combined native reviewed history + rotated keys + DB-owned time.
No hosted provider auth, credentials, endpoint, migration or writes.
"""
import json,secrets,hmac,hashlib
from psycopg.types.json import Jsonb
from .contracts import require
from .store import connect
from .history_shadow_rehearsal import ci_only,fingerprint
from .history_delta_rehearsal import event
from .hosted_increment_admission_ticket import issue,verify
from .rotated_private_transaction_fixture import install,CLOCK
from .test_all_scope_delta_transport_candidate import compact,definition
from .test_private_session_fence_fixture import SCHEMA,ENTRY,A,B,S,X,Y
from .nine_family_server_preflight import raw_digest

K="bfit_key_rotation_fixture.keyring"
HOLD=dict(status="review-required",releaseAdmission=False)

def rehearse(key,ticket,observed,history,new,now):
    ci_only()
    require(verify(key,ticket,observed,now),"independent reviewed ticket required")
    rev=observed["expectedRevision"];intent=observed["intent"];scope=observed["scope"]
    require(observed["subject"]==A and observed["session"]==S and observed["account"]==X and len(history)==rev and 1<=rev<=10,"fixed native context")
    require(raw_digest(history[-1])==observed["baseDigest"] and raw_digest(new)==observed["candidateDigest"] and event(history[-1],new,rev+1)["scope"]==scope,"native records changed")
    keys={kid:secrets.token_bytes(32) for kid in ("fixture-write-old","fixture-write-new","fixture-read-new")}
    payload=compact(new);digest=observed["candidateDigest"];denials=0
    with connect() as db,db.transaction(force_rollback=True):
        db.execute("SET LOCAL statement_timeout='15s'")
        db.execute("SET LOCAL lock_timeout='5s'")
        for role in ("anon","authenticated","service_role"):db.execute("CREATE ROLE "+role+" NOLOGIN NOINHERIT NOBYPASSRLS")
        db.execute("CREATE SCHEMA extensions")
        db.execute("CREATE EXTENSION pgcrypto WITH SCHEMA extensions")
        db.execute("CREATE SCHEMA bfit_admission_fixture")
        db.execute("CREATE SCHEMA bfit_account")
        for name,source in (("qa_canonical_nine","bfit_admitted_qa_history_first_link-applied-20261210065910.sql"),("qa_delta_fingerprint","bfit_admitted_qa_history_increment-applied-20261210071819.sql")):
            db.execute(definition(source,name))
        install(db,trusted_clock=True)
        def db_now():return db.execute("SELECT "+CLOCK+" t").fetchone()["t"]
        initial=db_now();seal=observed["validatorSeal"]
        db.execute("INSERT INTO "+SCHEMA+".validator_state VALUES (true,%s)",(seal,))
        for kid,material in keys.items():
            db.execute("INSERT INTO "+K+" VALUES (%s,%s,%s,%s,%s,%s,%s,false)",(kid,"append" if "write" in kid else "receipt",material,seal,initial-60000,initial+120000,initial+180000))
        for sub,account,n,rows in ((A,X,rev,history[-1]),(B,Y,1,history[0])):
            db.execute("INSERT INTO "+SCHEMA+".subject_state VALUES (%s,true,false,false,NULL,'authenticated')",(sub,))
            db.execute("INSERT INTO "+SCHEMA+".account_state VALUES (%s,%s,'active',%s,true,%s,%s,0,%s,%s)",(account,sub,observed["identityRevision"],observed["consentRevision"],observed["epoch"],n,raw_digest(rows)))
            db.execute("INSERT INTO "+SCHEMA+".anchor VALUES (%s,%s)",(account,Jsonb(dict(revision=1,digest=raw_digest(history[0]),rows=history[0]))))
        db.execute("INSERT INTO "+SCHEMA+".session_state VALUES (%s,%s,NULL)",(S,A))
        for n in range(2,rev+1):
            d=event(history[n-2],history[n-1],n)
            db.execute("INSERT INTO "+SCHEMA+".event VALUES (%s,%s,%s,%s,%s)",(X,n,"fixture-native-increment-"+str(n-1),Jsonb(d),fingerprint(d)))
        def wrapped(kid,start,end):
            e=dict(observed,issuedAt=start,expiresAt=end)
            if "write" in kid:
                t=issue(keys[kid],e,start,review=lambda q:q==e and verify(key,ticket,observed,now))
            else:
                raw=b"bfit-fixture-hosted-retry-readback-v1\x00"+json.dumps(e,sort_keys=True,separators=(",",":"),ensure_ascii=True,allow_nan=False).encode("ascii")
                t=dict(envelope=e,tag=hmac.new(keys[kid],raw,hashlib.sha256).hexdigest())
            return dict(kid=kid,ticket=t)
        def entry(name,args):
            db.execute("SET LOCAL ROLE "+ENTRY)
            try:return db.execute("SELECT "+SCHEMA+"."+name+"("+",".join(["%s"]*len(args))+") r",args).fetchone()["r"]
            finally:db.execute("RESET ROLE")
        def append(t,account=X):return entry("append_fixture",(Jsonb(t),account,intent,rev,payload))
        def receipt(t,account=X):return entry("receipt_fixture",(Jsonb(t),account,intent,rev+1,digest))
        def count():return db.execute("SELECT count(*) n FROM "+SCHEMA+".event").fetchone()["n"]
        def read(account,n):return db.execute("SELECT "+SCHEMA+".recover(%s,%s) r",(account,n)).fetchone()["r"]
        def deny(result):
            nonlocal denials
            require(result==HOLD,"rotated native denial failed");denials+=1
        t=db_now()
        old=wrapped("fixture-write-old",t-100,t+30000)
        new_ticket=wrapped("fixture-write-new",t-100,t+30000)
        read_ticket=wrapped("fixture-read-new",t-100,t+30000)
        deny(append(None));deny(append(dict(old,kid="fixture-write-new")))
        deny(append(wrapped("fixture-write-old",t-3000,t-1000)))
        deny(append(wrapped("fixture-write-old",t+30000,t+40000)))
        deny(append(old,account=Y));deny(receipt(read_ticket));deny(append(read_ticket))
        require(count()==rev-1,"precommit history changed")
        db.execute("UPDATE "+K+" SET revoked=true WHERE kid='fixture-write-old'")
        deny(append(old))
        require(append(new_ticket)==dict(status="fixture-committed",revision=rev+1,digest=digest,releaseAdmission=False),"rotated native commit failed")
        db.execute("UPDATE "+K+" SET revoked=true WHERE kid='fixture-write-new'")
        t=db_now();read_ticket=wrapped("fixture-read-new",t-100,t+30000)
        want=dict(status="fixture-replay-noop",revision=rev+1,digest=digest,releaseAdmission=False)
        require(receipt(read_ticket)==want and receipt(read_ticket)==want,"fresh receipt after key revocation failed")
        deny(append(new_ticket));deny(receipt(new_ticket));deny(receipt(read_ticket,account=Y))
        with db.transaction(force_rollback=True):
            db.execute("UPDATE "+SCHEMA+".account_state SET consent_enabled=false WHERE account_id=%s",(X,))
            deny(receipt(read_ticket))
        with db.transaction(force_rollback=True):
            db.execute("UPDATE "+K+" SET revoked=true WHERE kid='fixture-read-new'")
            deny(receipt(read_ticket))
        require(receipt(read_ticket)==want and count()==rev,"duplicate or missing effect")
        require(read(X,rev+1)==payload and read(Y,1)==compact(history[0]),"native/rival changed")
        for n,rows in enumerate(history,1):require(read(X,n)==compact(rows),"historical revision changed")
        require(denials==13,"denial inventory")
    with connect() as db:
        for schema in (SCHEMA,"bfit_key_rotation_fixture"):
            require(db.execute("SELECT to_regnamespace(%s) IS NULL ok",(schema,)).fetchone()["ok"],"fixture schema leaked")
    return dict(rotatedNativeDenials=13,rotatedNativeAppend=True,rotatedNativeReceipt=True,rotatedNativeDatabaseClock=True,rotatedNativeRollback=True)
