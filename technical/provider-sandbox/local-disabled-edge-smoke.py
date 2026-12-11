"""Local operator only: verify actual hard-disabled staging HTTP boundary.
No database access, writes, signer setup, token acquisition or secret storage.
Only call the fixed endpoint, never follow redirects or use proxy env vars.
"""
import argparse,getpass,json,re,ssl,sys
from urllib.error import HTTPError
from urllib.request import Request,build_opener,ProxyHandler,HTTPSHandler,HTTPRedirectHandler

URL="https://plymigufepnnlzgybpuh.supabase.co/functions/v1/bfit-mixed-workout-staging"
HOLD={"status":"review-required","releaseAdmission":False}
JWT=re.compile(r"[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\Z")
PUBLISHABLE=re.compile(r"sb_publishable_[A-Za-z0-9_-]{8,200}\Z")
class Hold(Exception):pass
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):return None
def transport():
    ctx=ssl.create_default_context()
    ctx.minimum_version=ssl.TLSVersion.TLSv1_2
    return build_opener(ProxyHandler({}),HTTPSHandler(context=ctx),NoRedirect())
def invoke(opener,token=None,key=None):
    headers={"Content-Type":"application/json","Accept":"application/json"}
    if token is not None:
        if not isinstance(token,str) or len(token)>8192 or not JWT.fullmatch(token):raise Hold("invalid local access token format")
        if not isinstance(key,str) or not PUBLISHABLE.fullmatch(key):raise Hold("publishable key required")
        headers.update(Authorization="Bearer "+token,apikey=key)
    request=Request(URL,data=b"{}",headers=headers,method="POST")
    try:
        try:response=opener.open(request,timeout=10)
        except HTTPError as exc:response=exc
        with response:
            if response.geturl()!=URL:raise Hold("redirect refused")
            status=response.status
            body=response.read(2049)
            if len(body)>2048:raise Hold("unexpected response size")
            return status,body,response.headers
    except Hold:raise
    except Exception:raise Hold("network or TLS verification failed") from None
def verify(opener,token=None,key=None):
    code,_,_=invoke(opener)
    if code!=401:raise Hold("unauthenticated request not denied with HTTP 401")
    print("ANONYMOUS_GATE_PASS status=401")
    if token is None:return False
    code,body,headers=invoke(opener,token,key)
    if code!=503:raise Hold("authenticated hard-disabled response not HTTP 503")
    try:decoded=json.loads(body)
    except Exception:raise Hold("unexpected response format") from None
    if decoded!=HOLD or headers.get("Cache-Control","").lower()!="no-store":raise Hold("disabled response mismatch")
    print("AUTHENTICATED_HARD_DISABLED_PASS status=503 releaseAdmission=false")
    return True
def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--authenticated",action="store_true",help="prompt for a current disposable QA access token locally")
    args=parser.parse_args()
    try:
        token=key=None
        if args.authenticated:
            if not sys.stdin.isatty() or not sys.stderr.isatty():raise Hold("interactive terminal required")
            if input("Confirm this is the approved disposable QA account (type DISPOSABLE): ")!="DISPOSABLE":raise Hold("not confirmed")
            token=getpass.getpass("Current disposable QA access JWT (local only): ")
            key=getpass.getpass("Project publishable key (local only): ")
            if not JWT.fullmatch(token) or len(token)>8192 or not PUBLISHABLE.fullmatch(key):raise Hold("credential format invalid")
        complete=verify(transport(),token,key)
        if not complete:print("HOLD: authenticated disabled response not tested")
        return 0 if complete else 2
    except (Hold,KeyboardInterrupt) as exc:
        print("HOLD: "+(str(exc) if isinstance(exc,Hold) else "operator cancelled"),file=sys.stderr)
        return 2
if __name__=="__main__":sys.exit(main())
