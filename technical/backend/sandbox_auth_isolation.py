"""Owner-run disposable BFit sandbox provider isolation smoke, never production.
Two sessions for A, one for B. No signup, account enrollment, real records, writes
to training, privileged key, retry, credential logging or authority admission.
"""
import argparse,base64,getpass,json,re,uuid
from dataclasses import dataclass
import httpx
from .sandbox_auth_smoke import valid_key

SANDBOX_REF="plymigufepnnlzgybpuh"
ORIGIN="https://"+SANDBOX_REF+".supabase.co"
REQUIRED=("anonymousDenied","sameSubjectTwoSessions","differentSubject","privateSchemaDenied",
          "localLogout","revokedRefreshDenied","otherDeviceSurvives","otherAccountSurvives","cleanupConfirmed")
def token(value,lo,hi):
    return value if isinstance(value,str) and lo<=len(value)<=hi and re.fullmatch(r"[A-Za-z0-9_.-]+",value) else None
def uuid_text(v):
    try:return str(uuid.UUID(v))==v
    except (ValueError,TypeError,AttributeError):return False
def session_claim(access,subject):
    # Correlation only. These decoded claims are not a signature check or authorization.
    try:
        parts=access.split(".")
        if len(parts)!=3:return None
        b=parts[1];claims=json.loads(base64.urlsafe_b64decode(b+"="*(-len(b)%4)))
        if claims.get("sub")!=subject or claims.get("iss")!=ORIGIN+"/auth/v1" or not uuid_text(claims.get("session_id")):return None
        return claims["session_id"]
    except Exception:return None
@dataclass(repr=False)
class Session:
    access:str
    refresh:str|None
    subject:str|None=None
    session:str|None=None
    revoked:bool=False
    logout_attempted:bool=False

def smoke(client,ref,key,credentials,*,confirmed=False):
    result={k:False for k in REQUIRED}
    result.update({"cleanupRequired":False,"unexpectedRefreshCleanup":False,
                   "productionEnabled":False,"uploadAuthorized":False,"accountAuthorityProven":False})
    if ref!=SANDBOX_REF or confirmed is not True or not valid_key(key):return result
    if not isinstance(credentials,(list,tuple)) or len(credentials)!=2:return result
    for c in credentials:
        if not isinstance(c,(list,tuple)) or len(c)!=2:return result
        email,pw=c
        if not isinstance(email,str) or not 3<=len(email)<=254 or "@" not in email or not isinstance(pw,str) or not 1<=len(pw)<=1024:return result
    if credentials[0][0].strip().casefold()==credentials[1][0].strip().casefold():return result
    sessions=[]
    def request(method,path,body=None,bearer=None,profile=None):
        headers={"apikey":key,"Accept":"application/json"}
        if bearer:headers["Authorization"]="Bearer "+bearer
        if profile:headers["Accept-Profile"]=profile
        with client.stream(method,ORIGIN+path,headers=headers,json=body,follow_redirects=False) as response:
            if response.status_code!=200:return response.status_code,None
            raw=bytearray()
            for part in response.iter_bytes():
                raw.extend(part)
                if len(raw)>65536:raise ValueError("Response exceeded limit")
            return response.status_code,json.loads(raw)
    def user(s):
        status,v=request("GET","/auth/v1/user",bearer=s.access)
        return v if status==200 and isinstance(v,dict) and uuid_text(v.get("id")) and v.get("is_anonymous") is False and v.get("email_confirmed_at") else None
    def login(credentials):
        # A failed/ambiguous password exchange may have created a session; owner checks dashboard.
        result["cleanupRequired"]=True
        status,data=request("POST","/auth/v1/token?grant_type=password",{"email":credentials[0],"password":credentials[1]})
        if status!=200 or not isinstance(data,dict):return None
        access=token(data.get("access_token"),20,8192);refresh=token(data.get("refresh_token"),10,2048)
        if not access:return None
        s=Session(access,refresh);sessions.append(s)
        if not refresh or str(data.get("token_type","")).lower()!="bearer":return None
        verified=user(s);initial=data.get("user")
        if not verified or not isinstance(initial,dict) or initial.get("id")!=verified["id"]:return None
        if str(verified.get("email","")).casefold()!=credentials[0].casefold():return None
        s.subject=verified["id"];s.session=session_claim(s.access,s.subject)
        return s if s.session else None
    def revoke(s):
        if s.revoked:return True
        if s.logout_attempted:return False
        s.logout_attempted=True
        status,_=request("POST","/auth/v1/logout?scope=local",bearer=s.access)
        s.revoked=status==204
        return s.revoked
    def deny_private(s):
        status,_=request("GET","/rest/v1/identity?select=account_id&limit=1",bearer=s.access,profile="bfit_account")
        # A successful empty response is NOT evidence of schema isolation.
        return status in (401,403,404,406)
    try:
        status,_=request("GET","/auth/v1/user")
        result["anonymousDenied"]=status in (401,403)
        if not result["anonymousDenied"]:return result
        a1=login(credentials[0])
        if not a1:return result
        a2=login(credentials[0])
        if not a2:return result
        b=login(credentials[1])
        if not b:return result
        result["sameSubjectTwoSessions"]=a1.subject==a2.subject and a1.session!=a2.session
        result["differentSubject"]=b.subject!=a1.subject and len({a1.session,a2.session,b.session})==3
        if not result["sameSubjectTwoSessions"] or not result["differentSubject"]:return result
        result["privateSchemaDenied"]=all(deny_private(s) for s in (a1,a2,b))
        result["localLogout"]=revoke(a1)
        if not result["localLogout"]:return result
        status,renewed=request("POST","/auth/v1/token?grant_type=refresh_token",{"refresh_token":a1.refresh})
        result["revokedRefreshDenied"]=status in (400,401,403)
        if status==200 and isinstance(renewed,dict):
            access=token(renewed.get("access_token"),20,8192)
            if access:
                unexpected=Session(access,token(renewed.get("refresh_token"),10,2048));sessions.append(unexpected)
                result["unexpectedRefreshCleanup"]=revoke(unexpected)
        ua=user(a2);ub=user(b)
        result["otherDeviceSurvives"]=bool(ua and ua["id"]==a2.subject)
        result["otherAccountSurvives"]=bool(ub and ub["id"]==b.subject)
    except Exception:pass
    finally:
        # Best-effort cleanup each confirmed session once. No retries of an
        # ambiguous logout request for a session that already received one.
        cleanup=True
        for s in sessions:
            if not s.revoked:
                try:
                    cleanup=revoke(s) and cleanup
                except Exception:cleanup=False
        result["cleanupConfirmed"]=bool(cleanup and len(sessions)==3 and all(s.revoked for s in sessions))
        result["cleanupRequired"]=not result["cleanupConfirmed"] if sessions or result["cleanupRequired"] else False
    return result

def main():
    parser=argparse.ArgumentParser(description="BFit disposable sandbox: three-session isolation smoke")
    parser.add_argument("--project-ref",required=True);args=parser.parse_args()
    if args.project_ref!=SANDBOX_REF:print("Refused: only the BFit sandbox project is accepted.");return 2
    print("Target:",ORIGIN)
    if input("Confirm two dedicated disposable test users (type SANDBOX): ")!="SANDBOX":return 2
    key=getpass.getpass("Modern publishable key: ")
    if not valid_key(key):print("Refused: publishable keys only.");return 2
    a=(input("Test user A email: ").strip(),getpass.getpass("Test user A password: "))
    b=(input("Test user B email: ").strip(),getpass.getpass("Test user B password: "))
    try:
        with httpx.Client(timeout=httpx.Timeout(10),trust_env=False,follow_redirects=False) as client:
            result=smoke(client,args.project_ref,key,[a,b],confirmed=True)
        print(json.dumps(result,indent=2))
        if result["cleanupRequired"]:print("Check Auth sessions in the sandbox dashboard; do not automatically retry.")
        return 0 if all(result[k] for k in REQUIRED) else 1
    except (Exception,KeyboardInterrupt):
        print("Test stopped; verify sandbox sessions. No credentials recorded.");return 1
if __name__=="__main__":raise SystemExit(main())
