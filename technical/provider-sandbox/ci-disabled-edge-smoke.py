"""One bounded live QA smoke. Reuses approved disposable credentials; no writes.
No token/response output, no retries, local logout in finally. CI only.
"""
import importlib.util,json,os,pathlib,secrets,sys
from urllib.request import Request
from urllib.error import HTTPError
spec=importlib.util.spec_from_file_location("smoke",pathlib.Path(__file__).with_name("local-disabled-edge-smoke.py"))
s=importlib.util.module_from_spec(spec);spec.loader.exec_module(s)
BASE="https://plymigufepnnlzgybpuh.supabase.co/auth/v1/"
class Hold(Exception):pass
def auth(opener,route,method,key,token=None,body=None):
    assert route in ("token?grant_type=password","logout?scope=local")
    headers={"apikey":key,"Content-Type":"application/json","Accept":"application/json"}
    if token:headers["Authorization"]="Bearer "+token
    req=Request(BASE+route,method=method,headers=headers,data=json.dumps(body,separators=(",",":")).encode() if body is not None else None)
    try:
        try:r=opener.open(req,timeout=10)
        except HTTPError as exc:r=exc
        with r:
            if r.geturl()!=BASE+route:raise Hold("auth redirect refused")
            code=r.status;raw=r.read(65537)
            if len(raw)>65536:raise Hold("auth response size")
            return code,raw
    except Hold:raise
    except Exception:raise Hold("auth network failure") from None
CANARY="https://plymigufepnnlzgybpuh.supabase.co/functions/v1/bfit-mixed-transport-canary"
SESSION="https://plymigufepnnlzgybpuh.supabase.co/rest/v1/rpc/bfit_qa_session_active"
def canary_call(opener,key,namespace,token=None):
    headers={"Content-Type":"application/json","Accept":"application/json"}
    if key is not None:headers["apikey"]=key
    if token:headers["Authorization"]="Bearer "+token
    req=Request(CANARY,data=json.dumps({"namespace":namespace},separators=(",",":")).encode(),method="POST",headers=headers)
    try:
        try:r=opener.open(req,timeout=15)
        except HTTPError as exc:r=exc
        with r:
            if r.geturl()!=CANARY:raise Hold("canary redirect refused")
            raw=r.read(2049)
            if len(raw)>2048:raise Hold("canary response too large")
            if token is None:
                print("TRANSPORT_CANARY_DENIAL_STATUS "+("no-credentials" if key is None else "publishable-only")+"="+str(r.status),flush=True)
                if key is None:
                    if r.status not in (401,403):raise Hold("canary unauthenticated gateway did not deny")
                elif r.status not in (401,403):
                    if r.status!=409 or r.headers.get("Cache-Control","").lower()!="no-store" or json.loads(raw)!={"status":"review-required","releaseAdmission":False}:raise Hold("publishable-only request did not fail closed")
            else:
                if r.status!=409 or r.headers.get("Cache-Control","").lower()!="no-store" or json.loads(raw)!={"status":"review-required","releaseAdmission":False}:raise Hold("canary no-config hold failed")
    except Hold:raise
    except Exception:raise Hold("canary transport failed") from None
def active_session(opener,key,token):
    req=Request(SESSION,data=b"{}",method="POST",headers={"apikey":key,"Authorization":"Bearer "+token,"Content-Type":"application/json","Accept":"application/json"})
    try:
        with opener.open(req,timeout=10) as r:
            if r.geturl()!=SESSION or r.status!=200 or json.loads(r.read(64)) is not True:raise Hold("active disposable session not verified")
    except Hold:raise
    except Exception:raise Hold("session verification failed") from None
def main():
    if os.environ.get("CI")!="true":raise Hold("CI only")
    key=os.environ.pop("BFIT_PUBLIC_KEY","")
    email=os.environ.pop("BFIT_SANDBOX_TEST_EMAIL","")
    password=os.environ.pop("BFIT_SANDBOX_TEST_PASSWORD","")
    if email!="bfit-qa-test@example.com" or len(password)<16 or not s.PUBLISHABLE.fullmatch(key):
        raise Hold("approved disposable credentials unavailable")
    opener=s.transport()
    if s.verify(opener) is not False:raise Hold("anonymous smoke mismatch")
    namespace=secrets.token_hex(12)
    canary_call(opener,None,namespace)
    canary_call(opener,key,namespace)
    print("TRANSPORT_CANARY_ANONYMOUS_DENIED",flush=True)
    code,raw=auth(opener,"token?grant_type=password","POST",key,body={"email":email,"password":password})
    if code!=200:raise Hold("disposable login denied; no retry")
    try:
        data=json.loads(raw)
        token=data["access_token"]
        if not isinstance(token,str) or not s.JWT.fullmatch(token) or len(token)>8192:raise ValueError()
    except Exception:raise Hold("login response malformed; check disposable sessions") from None
    try:
        if data.get("user",{}).get("email")!=email:raise Hold("disposable identity mismatch")
        if s.verify(opener,token,key) is not True:raise Hold("authenticated smoke incomplete")
        active_session(opener,key,token)
        canary_call(opener,key,namespace,token)
        print("TRANSPORT_CANARY_NO_CONFIG_HOLD_PASS; active_session=true; no_signing=true",flush=True)
    finally:
        code,_=auth(opener,"logout?scope=local","POST",key,token)
        if code not in (200,204):raise Hold("logout not confirmed; check disposable sessions")
        print("DISPOSABLE_LOCAL_LOGOUT_PASS",flush=True)
    print("HOSTED_DISABLED_EDGE_SMOKE_PASS; no_workout_write=true; activation=false")
if __name__=="__main__":
    try:main()
    except (Exception,KeyboardInterrupt) as exc:
        print("HOLD: "+(str(exc) if isinstance(exc,(Hold,s.Hold)) else "redacted failure"),file=sys.stderr)
        sys.exit(2)
