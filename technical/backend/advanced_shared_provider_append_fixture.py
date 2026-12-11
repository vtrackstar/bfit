"""Private CI-only advanced append using existing provider-shaped storage and
exact existing admitted-session helper SQL. Synthetic auth claims and key only.
No HTTP, production identity, deployed signer, grant or hosted writes."""
import os,json,hmac,hashlib,secrets
from pathlib import Path
from psycopg.types.json import Jsonb
from .advanced_shared_provider_head_loader_fixture import load,decode,encode,sha,seal,intent,candidate_bytes
from .advanced_shared_history_fixture import reconstruct
from .advanced_shared_admission_fixture import PIN
from .nine_family_server_preflight import raw_digest,exact,hex_digest
from .test_provider_sandbox_schema import A,B,X,Y
from .test_private_session_fence_fixture import S
P="bfit_training_candidate"
DOMAIN=b"bfit-ci-advanced-append-v1\x00"
def sign(key,v):
    return hmac.new(key,DOMAIN+encode(v).encode(),hashlib.sha256).hexdigest()
def install_session(db):
    # Exact helper bodies from previously applied QA auth SQL, never apply
    # migrations wholesale. Only install on the disposable CI database.
    if os.environ.get("CI")!="true" or os.environ.get("BFIT_ADVANCED_PG17")!="1" or db.info.dbname!="bfit_synthetic" or db.info.host not in ("127.0.0.1","::1"):raise ValueError("isolated only")
    db.execute("CREATE TABLE auth.users(id uuid PRIMARY KEY,role text,email text,email_confirmed_at timestamptz,banned_until timestamptz,deleted_at timestamptz,is_anonymous boolean NOT NULL)")
    db.execute("CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid REFERENCES auth.users,not_after timestamptz)")
    db.execute("CREATE TABLE bfit_account.qa_native_subject(subject uuid PRIMARY KEY REFERENCES auth.users)")
    db.execute("CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$")
    db.execute("CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$")
    root=Path(__file__).resolve().parents[1]/"provider-sandbox"
    for file,name in (("qa-session-readonly-applied-20261210062049.sql","qa_session_active"),("bfit_admitted_account_enrollment-applied-20261210064030.sql","admitted_session_subject")):
        source=(root/file).read_text()
        start=source.index("CREATE FUNCTION bfit_account."+name+"()")
        end=source.index("REVOKE ALL ON FUNCTION bfit_account."+name+"()",start)
        db.execute(source[start:end])
        db.execute("REVOKE ALL ON FUNCTION bfit_account."+name+"() FROM PUBLIC,anon,authenticated,service_role")
    db.execute("GRANT EXECUTE ON FUNCTION bfit_account.admitted_session_subject() TO bfit_training_writer")
    for sub in (A,B):
        db.execute("INSERT INTO auth.users VALUES (%s,'authenticated','bfit-qa-test@example.com',clock_timestamp(),NULL,NULL,false)",(sub,))
    db.execute("INSERT INTO auth.sessions VALUES (%s,%s,NULL),(%s,%s,NULL)",(S,A,B,B))
    db.execute("INSERT INTO bfit_account.qa_native_subject VALUES (%s)",(A,))

def qualify_append(db,snapshot,review_result,commands_raw,scope):
    """Ticket minted in private harness from actual sealed-engine review, not
    request JSON; use exact same provider head and event tables. No raw client
    scope/role/claims accepted. Existing writer role only within fixture."""
    if os.environ.get("CI")!="true" or os.environ.get("BFIT_ADVANCED_PG17")!="1" or db.info.dbname!="bfit_synthetic" or db.info.host not in ("127.0.0.1","::1"):raise ValueError("isolated only")
    key=secrets.token_bytes(32)
    clock=lambda:db.execute("SELECT floor(extract(epoch from clock_timestamp())*1000)::bigint").fetchone()[0]
    state=decode(snapshot["stateRaw"]);encoded=candidate_bytes(snapshot["stateRaw"],commands_raw)
    if not exact(review_result,("status","batchId","baseRevision","baseDigest","candidateDigest","commandDigest","build","writeAuthorized","releaseAdmission")) or review_result["status"]!="qa-workout-reviewed" or review_result["build"]!=PIN or review_result["writeAuthorized"] is not False or review_result["releaseAdmission"] is not False or review_result["baseRevision"]!=snapshot["revision"] or review_result["baseDigest"]!=snapshot["digest"] or review_result["candidateDigest"]!=encoded["digest"] or review_result["commandDigest"]!=encoded["commandDigest"]:raise ValueError("review binding")
    commands=decode(commands_raw);batch=review_result["batchId"]
    t=clock()
    body=dict(purpose="advanced-append",account=X,subject=A,session=S,identityRevision=1,consentRevision=1,consentEpoch=1,generation=snapshot["generation"],review=review_result,issuedAt=t,expiresAt=t+30000)
    ticket=dict(body=body,tag=sign(key,body))
    # Only the trusted server fixture sets provider claims, after synthetic
    # auth. Never use these GUC values as actual production JWT verification.
    sec=t//1000
    claims=dict(sub=A,session_id=S,role="authenticated",aud="authenticated",iss="https://plymigufepnnlzgybpuh.supabase.co/auth/v1",is_anonymous=False,iat=sec,exp=sec+120)
    db.execute("SELECT set_config('request.jwt.claim.sub',%s,true),set_config('request.jwt.claims',%s,true)",(A,json.dumps(claims)))
    def session_check():
        return db.execute("SELECT bfit_account.admitted_session_subject()::text").fetchone()[0]
    def context():
        if session_check()!=A:raise ValueError("session")
        i=db.execute("SELECT auth_subject::text,lifecycle,revision FROM bfit_account.identity WHERE account_id=%s",(X,)).fetchone()
        c=db.execute("SELECT enabled,revision,epoch FROM "+P+".consent WHERE account_id=%s",(X,)).fetchone()
        if i!=(A,"active",1) or c!=(True,1,1):raise ValueError("consent")
        return i,c
    def get():
        return load(db,account=X,subject=A,scope=scope,fictional=True)
    def transact(v=ticket,raw=commands_raw,*,interrupt=False):
        with db.transaction():
            if not exact(v,("body","tag")) or not isinstance(v["tag"],str) or not hmac.compare_digest(sign(key,v["body"]),v["tag"]):raise ValueError("signature")
            e=v["body"];now=clock()
            if not exact(e,tuple(body)) or any(e[k]!=body[k] for k in body if k not in ("issuedAt","expiresAt")) or not e["issuedAt"]<=now<e["expiresAt"] or not 0<e["expiresAt"]-e["issuedAt"]<=30000 or sha(raw)!=e["review"]["commandDigest"]:raise ValueError("ticket binding")
            # Lock current provider subject/session BEFORE common account lock,
            # as existing native provider transaction does. Keep both through
            # commit and recheck current DB clock, not client time.
            if session_check()!=A:raise ValueError("session")
            db.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,58241029))",(X,))
            before=context()
            snap,receipts=get()
            if snap!=snapshot or batch in receipts:raise ValueError("stale append")
            candidate=candidate_bytes(snap["stateRaw"],raw)
            if candidate["digest"]!=review_result["candidateDigest"]:raise ValueError("candidate")
            current=decode(snap["stateRaw"]);events=[]
            for command in decode(raw):
                nxt=dict(current,revision=current["revision"]+1,advanced=current["advanced"]+[command])
                ev=dict(format=1,domain="advanced-command",build=PIN,scope=scope,generation=current["generation"],revision=nxt["revision"],baseDigest=raw_digest(current),nextDigest=raw_digest(nxt),command=command)
                current=reconstruct(current,ev,expected_event_digest=raw_digest(ev));events.append(ev)
            if encode(current)!=candidate["stateRaw"]:raise ValueError("exact event chain")
            receipt=seal(batch,events)
            for idx,ev in enumerate(events):
                payload=dict(event=ev,receipt=receipt if idx==len(events)-1 else None)
                db.execute("INSERT INTO "+P+".event(account_id,revision,intent,base_digest,next_digest,fingerprint,body) VALUES (%s,%s,%s,%s,%s,%s,%s)",(X,ev["revision"],intent(ev),ev["baseDigest"],ev["nextDigest"],raw_digest(payload),Jsonb(dict(format="mixed-history-v1",raw=encode(payload)))))
            if db.execute("UPDATE "+P+".head SET revision=%s,digest=%s WHERE account_id=%s AND revision=%s AND generation=%s AND digest=%s",(current["revision"],candidate["digest"],X,snap["revision"],snap["generation"],snap["digest"])).rowcount!=1:raise ValueError("CAS")
            if interrupt:raise RuntimeError("after receipt and head")
            got,rs=get()
            if got["stateRaw"]!=candidate["stateRaw"] or got["digest"]!=candidate["digest"] or rs!={**receipts,batch:receipt} or context()!=before or clock()>=e["expiresAt"]:raise ValueError("final fence")
            return dict(revision=got["revision"],digest=got["digest"],receipt=receipt)
    def deny(fn,typ=ValueError):
        try:fn()
        except typ:return
        raise AssertionError("expected append denial")
    initial=get()
    deny(lambda:transact(dict(ticket,tag="0"*64)))
    deny(lambda:transact(raw="[]"))
    expired=dict(body,issuedAt=t-2000,expiresAt=t-1000)
    deny(lambda:transact(dict(body=expired,tag=sign(key,expired))))
    deny(lambda:transact(dict(body=dict(body,session=B),tag=sign(key,dict(body,session=B)))))
    for stmt,args in (
        ("DELETE FROM auth.sessions WHERE id=%s",(S,)),
        ("UPDATE auth.sessions SET not_after=clock_timestamp()-interval '1 second' WHERE id=%s",(S,)),
        ("DELETE FROM bfit_account.qa_native_subject WHERE subject=%s",(A,)),
        ("UPDATE "+P+".consent SET enabled=false WHERE account_id=%s",(X,)),
        ("UPDATE bfit_account.identity SET revision=2 WHERE account_id=%s",(X,)),
    ):
        with db.transaction(force_rollback=True):
            db.execute("RESET ROLE");db.execute(stmt,args);db.execute("SET LOCAL ROLE bfit_training_writer")
            deny(transact)
    deny(lambda:transact(interrupt=True),RuntimeError)
    assert get()==initial
    with db.transaction(force_rollback=True):
        result=transact()
        assert result["digest"]==encoded["digest"] and result["revision"]==snapshot["revision"]+len(commands)
        deny(transact) # a write ticket never serves as receipt authority
        assert get()[1][batch]==result["receipt"]
    assert get()==initial
    db.execute("SELECT set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claims','',true)")
    print("Provider-shaped signed advanced append: actual engine review, existing locked admitted-session helper, exact storage and receipt, ten denials, interrupted save rolled back; synthetic claims and key only")
