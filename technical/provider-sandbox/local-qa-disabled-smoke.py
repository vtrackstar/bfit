"""Actual isolated QA endpoint disabled smoke. No database or secret API.
Only disposable Auth login, one anonymous probe, one authenticated probe, local logout.
"""
import getpass,json,re,ssl,sys,warnings
from urllib.error import HTTPError
from urllib.request import Request,build_opener,ProxyHandler,HTTPSHandler,HTTPRedirectHandler
ROOT="https://plymigufepnnlzgybpuh.supabase.co"
PUBLIC="sb_publishable_Yxmfhv1caCkF68bmulXYEA_jkvaxCuA"
EMAIL="bfit-qa-test@example.com"
EDGE=ROOT+"/functions/v1/bfit-mixed-workout-qa"
LOGIN=ROOT+"/auth/v1/token?grant_type=password"
LOGOUT=ROOT+"/auth/v1/logout?scope=local"
HOLD={"status":"review-required","releaseAdmission":False}
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):return None
def request(opener,url,body=None,token=None):
    if url not in (EDGE,LOGIN,LOGOUT):raise ValueError("fixed destination")
    headers={"Accept":"application/json","Content-Type":"application/json"}
    if url!=EDGE or token:headers["apikey"]=PUBLIC
    if token:headers["Authorization"]="Bearer "+token
    data=None if body is None else json.dumps(body,separators=(",",":")).encode()
    req=Request(url,data=data,headers=headers,method="POST")
    try:r=opener.open(req,timeout=12)
    except HTTPError as e:r=e
    with r:
        if r.geturl()!=url:raise ValueError("redirect")
        raw=r.read(65537 if url==LOGIN else 2049)
        if len(raw)>(65536 if url==LOGIN else 2048):raise ValueError("response size")
        return r.status,raw,r.headers
def main():
    if not sys.stdin.isatty() or not sys.stderr.isatty():return 2
    warnings.simplefilter("error",getpass.GetPassWarning)
    ctx=ssl.create_default_context();ctx.minimum_version=ssl.TLSVersion.TLSv1_2
    op=build_opener(ProxyHandler({}),HTTPSHandler(context=ctx),NoRedirect())
    token=None;attempted=False;failed=False
    try:
        code,_,_=request(op,EDGE,{})
        if code!=401:raise ValueError("anonymous denial")
        print("QA_ANONYMOUS_DENIAL_PASS",flush=True)
        pw=getpass.getpass("Existing BFit disposable test account password: ")
        if len(pw)<16:raise ValueError("password format")
        attempted=True
        try:code,raw,_=request(op,LOGIN,{"email":EMAIL,"password":pw})
        finally:pw=None
        if code!=200:raise ValueError("login")
        data=json.loads(raw);raw=None
        candidate=data.get("access_token")
        if not isinstance(candidate,str) or len(candidate)>8192 or not re.fullmatch(r"[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+",candidate):raise ValueError("token")
        token=candidate;candidate=None
        if data.get("user",{}).get("email")!=EMAIL:raise ValueError("identity")
        data=None
        code,raw,headers=request(op,EDGE,{},token)
        if code!=503 or json.loads(raw)!=HOLD or headers.get("Cache-Control","").lower()!="no-store":raise ValueError("default disabled response")
        print("QA_AUTHENTICATED_DISABLED_PASS",flush=True)
    except (Exception,KeyboardInterrupt):
        failed=True;print("HOLD: QA disabled smoke incomplete; do not retry",flush=True)
    finally:
        if token:
            try:
                code,_,_=request(op,LOGOUT,token=token)
                if code not in (200,204):raise ValueError("logout")
                print("QA_LOGOUT_PASS",flush=True)
            except (Exception,KeyboardInterrupt):
                failed=True;print("HOLD: local logout unconfirmed",flush=True)
        elif attempted:
            failed=True;print("HOLD: login outcome unconfirmed",flush=True)
    if failed:return 2
    print("QA_DISABLED_ENDPOINT_PASS; activation=false",flush=True)
    return 0
if __name__=="__main__":sys.exit(main())
