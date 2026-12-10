"""CI-only private append + readback of independently reviewed UI-origin records.
The caller has mapped a verified synthetic native ticket to fixture UUIDs.
No hosted session, credentials, endpoint or customer write.
"""
import json,hashlib,hmac
from psycopg.types.json import Jsonb
from .contracts import require
from .store import connect
from .history_shadow_rehearsal import ci_only,fingerprint
from .history_delta_rehearsal import event
from .hosted_increment_admission_ticket import verify
from .hosted_increment_admission_contract import matches
from .test_all_scope_delta_transport_candidate import compact,definition
from .test_private_session_fence_fixture import ROOT,SCHEMA,ENTRY,A,B,S,X,Y
from .nine_family_server_preflight import raw_digest

def rehearse(key,ticket,observed,history,new,now):
    ci_only()
    require(verify(key,ticket,observed,now),"mapped native signature required")
    rev=observed["expectedRevision"];intent=observed["intent"];scope=observed["scope"]
    require(observed["subject"]==A and observed["session"]==S and observed["account"]==X and len(history)==rev and 1<=rev<=10,"fixed native context")
    require(raw_digest(history[-1])==observed["baseDigest"] and raw_digest(new)==observed["candidateDigest"] and event(history[-1],new,rev+1)["scope"]==scope,"native rows changed")
    payload=compact(new);digest=observed["candidateDigest"];denials=0
    with connect() as db,db.transaction(force_rollback=True):
        db.execute("SET LOCAL statement_timeout='15s'")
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
        source=(ROOT/"candidates/sql_admission_ticket_fixture.sql").read_text()
        require(source.count("bfit_admission_fixture.verify_ticket(")==2 and source.count("bfit-fixture-hosted-increment-admission-v1")==1,"receipt verifier source changed")
        db.execute(source.replace("bfit_admission_fixture.verify_ticket(","bfit_admission_fixture.verify_receipt_ticket(").replace("bfit-fixture-hosted-increment-admission-v1","bfit-fixture-hosted-retry-readback-v1"))
        db.execute((ROOT/"candidates/private_receipt_readback_fixture.sql").read_text())
        db.execute("INSERT INTO "+SCHEMA+".key_slot VALUES (true,%s,%s)",(key,observed["validatorSeal"]))
        for sub,account,n,rows in ((A,X,rev,history[-1]),(B,Y,1,history[0])):
            db.execute("INSERT INTO "+SCHEMA+".subject_state VALUES (%s,true,false,false,NULL,'authenticated')",(sub,))
            db.execute("INSERT INTO "+SCHEMA+".account_state VALUES (%s,%s,'active',%s,true,%s,%s,0,%s,%s)",(account,sub,observed["identityRevision"],observed["consentRevision"],observed["epoch"],n,raw_digest(rows)))
            db.execute("INSERT INTO "+SCHEMA+".anchor VALUES (%s,%s)",(account,Jsonb(dict(revision=1,digest=raw_digest(history[0]),rows=history[0]))))
        db.execute("INSERT INTO "+SCHEMA+".session_state VALUES (%s,%s,NULL)",(S,A))
        for n in range(2,rev+1):
            d=event(history[n-2],history[n-1],n)
            db.execute("INSERT INTO "+SCHEMA+".event VALUES (%s,%s,%s,%s,%s)",(X,n,"fixture-native-increment-"+str(n-1),Jsonb(d),fingerprint(d)))
        def entry(name,args):
            db.execute("SET LOCAL ROLE "+ENTRY)
            try:return db.execute("SELECT "+SCHEMA+"."+name+"("+",".join(["%s"]*len(args))+") r",args).fetchone()["r"]
            finally:db.execute("RESET ROLE")
        def append(t=ticket,at=now,final=now+1,account=X):
            return entry("append_fixture",(Jsonb(t),account,intent,rev,payload,at,final))
        # Fresh read authorization is issued by the fixture only after commit.
        # Domain-separated from the already independently reviewed write.
        fresh_at=observed["expiresAt"]+1
        fresh=dict(observed,issuedAt=fresh_at,expiresAt=fresh_at+1000)
        require(matches(fresh,fresh,fresh_at),"receipt envelope invalid")
        raw=b"bfit-fixture-hosted-retry-readback-v1\x00"+json.dumps(fresh,sort_keys=True,separators=(",",":"),ensure_ascii=True,allow_nan=False).encode("ascii")
        receipt=dict(envelope=fresh,tag=hmac.new(key,raw,hashlib.sha256).hexdigest())
        def readback(t=receipt,at=fresh_at,account=X):
            return entry("receipt_fixture",(Jsonb(t),account,intent,rev+1,digest,at))
        def read(account,n):
            return db.execute("SELECT "+SCHEMA+".recover(%s,%s) raw",(account,n)).fetchone()["raw"]
        def count():
            return db.execute("SELECT count(*) n FROM "+SCHEMA+".event").fetchone()["n"]
        hold=dict(status="review-required",releaseAdmission=False)
        for result in (append(None),append(dict(ticket,tag="0"*64)),append(final=observed["expiresAt"]),append(account=Y),readback(),append(receipt,at=fresh_at,final=fresh_at+1)):
            require(result==hold,"private native denial failed");denials+=1
        require(count()==rev-1 and read(X,rev)==compact(history[-1]),"denied effect changed history")
        require(append()==dict(status="fixture-committed",revision=rev+1,digest=digest,releaseAdmission=False),"private native append failed")
        want=dict(status="fixture-replay-noop",revision=rev+1,digest=digest,releaseAdmission=False)
        require(readback()==want and readback()==want,"private native receipt failed")
        for result in (append(),readback(ticket,at=now),readback(at=fresh["expiresAt"]),readback(account=Y),readback(dict(receipt,tag="0"*64))):
            require(result==hold,"private native retry denial failed");denials+=1
        with db.transaction(force_rollback=True):
            db.execute("UPDATE "+SCHEMA+".account_state SET consent_enabled=false WHERE account_id=%s",(X,))
            require(readback()==hold,"revoked receipt accepted");denials+=1
        require(readback()==want and count()==rev,"duplicate native effect")
        require(read(X,rev+1)==payload and read(Y,1)==compact(history[0]),"native readback or rival changed")
        for n,rows in enumerate(history,1):require(read(X,n)==compact(rows),"older native history changed")
        require(denials==12,"private native denial inventory")
    with connect() as db:
        require(db.execute("SELECT to_regnamespace(%s) IS NULL ok",(SCHEMA,)).fetchone()["ok"],"private schema leaked")
        require(db.execute("SELECT NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=%s) ok",(ENTRY,)).fetchone()["ok"],"private entry leaked")
    return dict(privateNativeDenials=12,privateNativeAppend=True,privateNativeReceipt=True,privateNativeRollback=True)
