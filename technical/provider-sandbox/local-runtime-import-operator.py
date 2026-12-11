"""Local-only operator for the already reviewed revoked transport and non-signing runtime canary.
No token is printed or stored. Fixed disposable email; local-only logout.
"""
import getpass, hashlib, json, re, runpy, secrets, sys, warnings
from pathlib import Path
from urllib.request import Request
warnings.simplefilter("error", getpass.GetPassWarning)
BASE_BLOB="d6252127953d040ee28bf1fcec211f5a3cb961ab"
EMAIL="bfit-qa-test@example.com"

def auth_request(opener, url, public, payload=None, token=None):
    headers={"apikey":public,"Accept":"application/json","Content-Type":"application/json"}
    if token:headers["Authorization"]="Bearer "+token
    body=None if payload is None else json.dumps(payload,separators=(",",":")).encode()
    with opener.open(Request(url,data=body,method="POST",headers=headers),timeout=12) as r:
        if r.geturl()!=url:raise ValueError("unexpected redirect")
        raw=r.read(65537)
        if len(raw)>65536:raise ValueError("response too large")
        if token:
            if r.status not in (200,204):raise ValueError("logout status")
            return None
        if r.status!=200:raise ValueError("login status")
        return json.loads(raw)

def main():
    root=Path(__file__).resolve().parent
    src=root/"bfit-preflight.py";ca=root/"prod-ca-2021.crt"
    if not sys.stdin.isatty() or not sys.stderr.isatty() or not ca.is_file():
        print("HOLD: interactive local terminal and official CA required");return 2
    raw=src.read_bytes()
    if hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()!=BASE_BLOB:
        print("HOLD: original script integrity mismatch");return 2
    m=runpy.run_path(str(src))
    if input("Confirm same reviewed machine, exclusive sandbox and revoked-only transport (type VERIFIED REVOKED ONLY): ")!="VERIFIED REVOKED ONLY":
        print("HOLD: not confirmed");return 2
    db=api=token=None;failure=False;login_attempted=False
    auth="https://"+m["PROJECT"]+".supabase.co/auth/v1"
    try:
        api=m["SecretAPI"](getpass.getpass("Scoped PAT (local only): "))
        db=m["connect_local"](ca,True,getpass.getpass("Database password (local only): "))
        db.execute("SET TRANSACTION READ ONLY");m["preflight"](db)
        subjects=db.execute("SELECT q.subject::text FROM bfit_account.qa_native_subject q JOIN auth.users u ON u.id=q.subject WHERE u.email=%s",(EMAIL,)).fetchall()
        if len(subjects)!=1:raise m["Hold"]("disposable identity not verified")
        subject=subjects[0][0];db.rollback()
        pw=getpass.getpass("Existing BFit disposable test account password (local only): ")
        if len(pw)<16:raise m["Hold"]("disposable password format")
        login_attempted=True
        try:s=auth_request(api.opener,auth+"/token?grant_type=password",m["PUBLIC_KEY"],{"email":EMAIL,"password":pw})
        finally:pw=None
        token=s.get("access_token") if isinstance(s,dict) else None
        if not isinstance(token,str) or len(token)>8192 or not re.fullmatch(r"[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+",token):
            token=None;raise m["Hold"]("disposable token format")
        if s.get("user",{}).get("id")!=subject or s.get("user",{}).get("email")!=EMAIL:
            raise m["Hold"]("disposable identity mismatch")
        s=None
        print("DISPOSABLE_QA_LOGIN_PASS",flush=True)
        db.execute("SET TRANSACTION READ WRITE")
        m["transfer"](db,api,secrets.token_hex(12),m["runtime_probe"](token))
        db.rollback()
    except (Exception,KeyboardInterrupt):
        failure=True;print("HOLD: local runtime test incomplete; do not retry",flush=True)
    finally:
        if db is not None:
            try:db.rollback()
            except Exception:failure=True;print("HOLD: rollback unconfirmed",flush=True)
        if token is not None:
            try:
                auth_request(api.opener,auth+"/logout?scope=local",m["PUBLIC_KEY"],token=token)
                print("DISPOSABLE_QA_LOGOUT_PASS",flush=True)
            except Exception:failure=True;print("HOLD: logout unconfirmed",flush=True)
        elif login_attempted:
            failure=True;print("HOLD: login outcome unconfirmed",flush=True)
        if db is not None:
            try:
                db.execute("SET TRANSACTION READ ONLY");m["preflight"](db)
            except Exception:failure=True;print("HOLD: final dormant state unconfirmed",flush=True)
            finally:
                try:db.rollback()
                finally:db.close()
    if failure:return 2
    print("LOCAL_RUNTIME_IMPORT_AND_CLEANUP_PASS; activation=false",flush=True)
    return 0
if __name__=="__main__":sys.exit(main())
