"""One bounded live QA smoke. Reuses approved disposable credentials; no writes.
No token/response output, no retries, local logout in finally. CI only.
"""
import importlib.util,json,os,pathlib,sys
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
def main():
    if os.environ.get("CI")!="true":raise Hold("CI only")
    key=os.environ.pop("BFIT_PUBLIC_KEY","")
    email=os.environ.pop("BFIT_SANDBOX_TEST_EMAIL","")
    password=os.environ.pop("BFIT_SANDBOX_TEST_PASSWORD","")
    if email!="bfit-qa-test@example.com" or len(password)<16 or not s.PUBLISHABLE.fullmatch(key):
        raise Hold("approved disposable credentials unavailable")
    opener=s.transport()
    if s.verify(opener) is not False:raise Hold("anonymous smoke mismatch")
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
