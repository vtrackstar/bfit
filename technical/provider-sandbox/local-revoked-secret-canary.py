"""Operator candidate only: revoked, rollback-only QA credential transport.
No live signing, no runtime config, no data writes, no public activation.
Default invocation is a no-network plan. Real execution requires separate
verified local transport approval; no credentials in command line or chat.
"""
import argparse,getpass,hashlib,json,re,secrets,ssl,sys
from pathlib import Path
from urllib.request import Request,build_opener,ProxyHandler,HTTPSHandler,HTTPRedirectHandler
PROJECT="plymigufepnnlzgybpuh"
API="https://api.supabase.com/v1/projects/"+PROJECT+"/secrets"
DIRECT="db."+PROJECT+".supabase.co"
POOL="aws-2-us-east-1.pooler.supabase.com"
GATE_SEAL="68086121e67cf4363fee943da860e78f4ad085d29766f377b12531a7424fac1f"
RESTORE_SEAL="fed6ad84c39c58c5a6c074fccc2d2ec1abd377a6382c52fc392f30a43fd46268"
VERIFIER_SEAL="5e65ae4a06f50bae4119e1da8e1c3032a7b952726b22355687006dbe5b970c34"
PURPOSES=("advanced-append","mixed-transition")
RUNTIME="https://"+PROJECT+".supabase.co/functions/v1/bfit-mixed-transport-canary"
PUBLIC_KEY="sb_publishable_Yxmfhv1caCkF68bmulXYEA_jkvaxCuA"
class Hold(Exception):pass
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):return None
class SecretAPI:
    def __init__(self,token,opener=None):
        if not re.fullmatch(r"sbp_fc[A-Za-z0-9_-]{12,500}",token):raise Hold("scoped PAT required; no classic token")
        self.token=token
        if opener is None:
            ctx=ssl.create_default_context();ctx.minimum_version=ssl.TLSVersion.TLSv1_2
            opener=build_opener(ProxyHandler({}),HTTPSHandler(context=ctx),NoRedirect())
        self.opener=opener
    def request(self,method,payload=None):
        expected={"GET":200,"POST":201,"DELETE":200}[method]
        body=None if payload is None else json.dumps(payload,separators=(",",":")).encode()
        req=Request(API,data=body,method=method,headers={"Authorization":"Bearer "+self.token,"Accept":"application/json","Content-Type":"application/json"})
        try:
            with self.opener.open(req,timeout=8) as response:
                if response.geturl()!=API or response.status!=expected:raise Hold("unexpected secret API result")
                raw=response.read(262145)
                if len(raw)>262144:raise Hold("secret API response too large")
                if method=="GET":
                    parsed=json.loads(raw)
                    if not isinstance(parsed,list) or len(parsed)>1000:raise Hold("secret metadata format")
                    names=[item.get("name") if isinstance(item,dict) else None for item in parsed]
                    if any(not isinstance(n,str) or not n for n in names) or len(names)!=len(set(names)):raise Hold("secret metadata invalid")
                    return set(names)
                return None
        except Hold:raise
        except Exception:raise Hold("secret API request failed or outcome unknown") from None
    def names(self):return self.request("GET")
    def create(self,values):return self.request("POST",[{"name":k,"value":v} for k,v in values.items()])
    def remove(self,names):return self.request("DELETE",list(names))

def identifiers(suffix):
    if not re.fullmatch(r"[0-9a-f]{24}",suffix):raise Hold("canary ID format")
    return tuple("BFIT_MIXED_TRANSPORT_TEST_"+suffix.upper()+"_"+x for x in ("APPEND","TRANSITION")),tuple("fixture-transport-"+suffix+"-"+x for x in ("a","t"))
def runtime_probe(token,opener=None):
    if not re.fullmatch(r"[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+",token) or len(token)>8192:raise Hold("disposable access JWT format")
    if opener is None:
        ctx=ssl.create_default_context();ctx.minimum_version=ssl.TLSVersion.TLSv1_2
        opener=build_opener(ProxyHandler({}),HTTPSHandler(context=ctx),NoRedirect())
    def run(suffix):
        identifiers(suffix)
        req=Request(RUNTIME,data=json.dumps({"namespace":suffix},separators=(",",":")).encode(),method="POST",headers={"Authorization":"Bearer "+token,"apikey":PUBLIC_KEY,"Content-Type":"application/json","Accept":"application/json"})
        try:
            with opener.open(req,timeout=20) as r:
                if r.geturl()!=RUNTIME or r.status!=200 or r.headers.get("Cache-Control","").lower()!="no-store":raise Hold("runtime import not verified")
                raw=r.read(2049)
                if len(raw)>2048 or json.loads(raw)!={"status":"transport-import-verified","releaseAdmission":False,"trainingWrites":False}:raise Hold("runtime import result mismatch")
        except Hold:raise
        except Exception:raise Hold("runtime import failed or timed out; no retry") from None
    return run

def require_pins(db):
    pins=db.execute("""SELECT
    encode(sha256(convert_to(pg_get_functiondef('bfit_mixed_gate_fixture.allowed(uuid,uuid,text)'::regprocedure),'UTF8')),'hex'),
    encode(sha256(convert_to(pg_get_functiondef('bfit_account.fixture_mixed_restore(uuid,text,bigint,bigint,bigint,bigint,text,uuid,text,text,boolean)'::regprocedure),'UTF8')),'hex'),
    encode(sha256(convert_to(pg_get_functiondef('bfit_mixed_key_fixture.verify_append(text,text)'::regprocedure),'UTF8')),'hex')""").fetchone()
    if pins!=(GATE_SEAL,RESTORE_SEAL,VERIFIER_SEAL):raise Hold("hosted source drift")

def preflight(db):
    """Only fixed reads. Never generate a key or call the management API."""
    if db.execute("SHOW transaction_read_only").fetchone()!=("on",):raise Hold("preflight must be read-only")
    require_pins(db)
    row=db.execute("""SELECT
    (SELECT count(*) FROM bfit_mixed_gate_fixture.admission),
    (SELECT count(*) FROM bfit_mixed_key_fixture.keyring),
    (SELECT count(*) FROM bfit_training_candidate.consent WHERE enabled),
    (SELECT count(*) FROM bfit_training_candidate.event WHERE body->>'format'='mixed-history-v1'),
    (SELECT count(*) FROM bfit_mixed_erasure_fixture.review),
    (SELECT count(*) FROM auth.sessions s JOIN bfit_account.qa_native_subject q ON q.subject=s.user_id WHERE s.not_after IS NULL OR s.not_after>clock_timestamp())""").fetchone()
    if row!=(0,0,0,0,0,0):raise Hold("dormant baseline not clean")
    acl=db.execute("""SELECT count(*) FROM pg_roles r WHERE r.rolname IN ('anon','authenticated','service_role')
     AND NOT has_table_privilege(r.rolname,'bfit_mixed_key_fixture.keyring','SELECT,INSERT,UPDATE,DELETE')
     AND NOT has_function_privilege(r.rolname,'bfit_mixed_key_fixture.verify_append(text,text)','EXECUTE')""").fetchone()
    if acl!=(3,):raise Hold("keyring privilege drift")
    print("LOCAL_READ_ONLY_PREFLIGHT_PASS; pins=3; denied_roles=3; dormant=true; no_secret_api=true",flush=True)

def transfer(db,api,suffix,check_runtime=None):
    """Caller owns database transaction and ALWAYS rolls back.
    Only exact test namespace keys; no signer uses these values.
    """
    names,kids=identifiers(suffix)
    if not db.execute("SELECT pg_try_advisory_xact_lock(58241029,34100)").fetchone()[0]:raise Hold("operator lease occupied")
    zero=db.execute("""SELECT
     (SELECT count(*) FROM bfit_mixed_gate_fixture.admission),
     (SELECT count(*) FROM bfit_mixed_key_fixture.keyring),
     (SELECT count(*) FROM bfit_training_candidate.consent WHERE enabled),
     (SELECT count(*) FROM bfit_training_candidate.event WHERE body->>'format'='mixed-history-v1'),
     (SELECT count(*) FROM bfit_mixed_erasure_fixture.review)""").fetchone()
    if zero!=(0,0,0,0,0):raise Hold("sandbox not dormant")
    require_pins(db)
    if check_runtime is not None:
        names=names+("BFIT_MIXED_TRANSPORT_TEST_"+suffix.upper()+"_COMMITMENT",)
    if set(names)&api.names():raise Hold("canary names occupied")
    # Names only, never values; operator can recover exact orphan names if
    # machine/process exits before cleanup. Database rows are uncommitted.
    print("CANARY_NAMESPACE "+suffix,flush=True)
    print("CANARY_CLEANUP_NAMES "+" ".join(names),flush=True)
    attempted=False;materials=[]
    try:
        for kid,purpose in zip(kids,PURPOSES):
            row=db.execute("""WITH t AS (SELECT floor(extract(epoch from clock_timestamp())*1000)::bigint AS now)
            INSERT INTO bfit_mixed_key_fixture.keyring(kid,material,issue_from,issue_until,verify_until,revoked,purpose)
            SELECT %s,extensions.gen_random_bytes(32),now,now+60000,now+90000,true,%s FROM t RETURNING material""",(kid,purpose)).fetchone()
            if row is None or not isinstance(row[0],(bytes,bytearray,memoryview)) or len(row[0])!=32:raise Hold("key generation failed or unexpected data type")
            materials.append(bytes(row[0]))
        if any(len(m)!=32 or m==bytes(32) for m in materials) or materials[0]==materials[1]:raise Hold("key shape")
        if db.execute("SELECT count(*) FROM bfit_mixed_key_fixture.keyring WHERE revoked AND kid IN (%s,%s)",kids).fetchone()[0]!=2:raise Hold("revocation mismatch")
        values=dict(zip(names,(m.hex() for m in materials)))
        if check_runtime is not None:
            rows=db.execute("SELECT subject::text FROM bfit_account.qa_native_subject").fetchall()
            if len(rows)!=1 or not re.fullmatch(r"[0-9a-f-]{36}",rows[0][0]):raise Hold("disposable identity not unique")
            now=db.execute("SELECT floor(extract(epoch from clock_timestamp())*1000)::bigint").fetchone()[0]
            values[names[2]]=json.dumps(dict(subject=rows[0][0],**{"from":now,"until":now+90000},append=hashlib.sha256(materials[0]).hexdigest(),transition=hashlib.sha256(materials[1]).hexdigest()),separators=(",",":"))
        attempted=True
        api.create(values)
        if not set(names)<=api.names():raise Hold("canary delivery incomplete")
        print("REVOKED_CANARY_STORE_METADATA_PASS",flush=True)
        if check_runtime is not None:
            check_runtime(suffix)
            print("REVOKED_CANARY_RUNTIME_IMPORT_PASS",flush=True)
    finally:
        # Do not commit or un-revoke. Even if DB/network fails, attempt
        # exact-name cleanup; a failed cleanup is a HOLD, not a success.
        if attempted:
            try:
                api.remove(names)
                if set(names)&api.names():raise Hold("canary secret residue")
            except Exception:raise Hold("cleanup uncertain; remove only printed canary names and verify absence") from None
        materials.clear()
    print("REVOKED_CANARY_SECRET_CLEANUP_PASS",flush=True)
def connect_local(ca,use_pool,password):
    import psycopg
    host=POOL if use_pool else DIRECT
    user="postgres."+PROJECT if use_pool else "postgres"
    # Explicit parameters avoid DSN/password command line or proxy use.
    return psycopg.connect(host=host,port=5432,dbname="postgres",user=user,password=password,
        sslmode="verify-full",sslrootcert=str(ca),connect_timeout=8,prepare_threshold=None,
        options="-c statement_timeout=5000 -c lock_timeout=2000 -c idle_in_transaction_session_timeout=90000")
def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--execute-revoked-canary",action="store_true")
    parser.add_argument("--preflight",action="store_true",help="read-only TLS and database pins/ACL check; no PAT or QA token required")
    parser.add_argument("--runtime-import",action="store_true",help="only after separate non-signing endpoint qualification; local disposable JWT required")
    parser.add_argument("--pooler",action="store_true",help="existing verified session pooler only")
    parser.add_argument("--ca",type=Path,help="official project CA certificate")
    args=parser.parse_args()
    if args.preflight and (args.execute_revoked_canary or args.runtime_import):parser.error("preflight is a separate read-only operation")
    if args.runtime_import and not args.execute_revoked_canary:parser.error("runtime import requires explicit canary execution")
    if not args.execute_revoked_canary and not args.preflight:
        print("PLAN ONLY: no network, no secrets, no state changes. Live canary requires approved secure result/log transport.")
        return 0
    if not sys.stdin.isatty() or not sys.stderr.isatty():
        print("HOLD: interactive terminal required",file=sys.stderr);return 2
    if not args.ca or not args.ca.is_file():
        print("HOLD: official project CA file required",file=sys.stderr);return 2
    if args.preflight:
        db=None
        try:
            db=connect_local(args.ca,args.pooler,getpass.getpass("Database password (local only): "))
            db.execute("SET TRANSACTION READ ONLY")
            preflight(db)
            return 0
        except (Exception,KeyboardInterrupt) as exc:
            print("HOLD: "+(str(exc) if isinstance(exc,Hold) else "read-only local preflight failed; no credentials printed"),file=sys.stderr)
            return 2
        finally:
            if db is not None:
                try:db.rollback()
                finally:db.close()
    if input("Confirm reviewed secure machine, CA, provider result logging, project-scoped token and exclusive operator (type VERIFIED REVOKED ONLY): ")!="VERIFIED REVOKED ONLY":
        print("HOLD: transport not confirmed",file=sys.stderr);return 2
    db=None
    try:
        api=SecretAPI(getpass.getpass("Project-scoped secrets read/write PAT (local only): "))
        db=connect_local(args.ca,args.pooler,getpass.getpass("Database password (local only): "))
        db.execute("SET TRANSACTION READ WRITE")
        # Never commit. Connection close after rollback; process crash also
        # rolls back on server disconnect/idle timeout.
        check_runtime=runtime_probe(getpass.getpass("Current disposable QA access JWT (local only): ")) if args.runtime_import else None
        transfer(db,api,secrets.token_hex(12),check_runtime)
        db.rollback()
        db.execute("SET TRANSACTION READ ONLY")
        if db.execute("SELECT count(*) FROM bfit_mixed_key_fixture.keyring").fetchone()[0]!=0:raise Hold("database key residue")
        db.rollback()
        print("REVOKED_CANARY_ROLLBACK_PASS; actual_runtime_read="+("true" if args.runtime_import else "false")+"; activation=false")
        return 0
    except (Exception,KeyboardInterrupt) as exc:
        print("HOLD: "+(str(exc) if isinstance(exc,Hold) else "local operation failed or was cancelled; inspect only redacted evidence"),file=sys.stderr)
        return 2
    finally:
        if db is not None:
            try:db.rollback()
            finally:db.close()
if __name__=="__main__":sys.exit(main())
