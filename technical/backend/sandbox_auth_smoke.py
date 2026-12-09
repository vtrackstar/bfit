"""Explicit owner-run hosted sandbox Auth smoke test. Not app authorization.
Uses only a publishable key; no service key, signup, recovery, data write or training sync.
All tokens stay in process memory; no request/response dumps or credential logging.
"""
import argparse,getpass,json,re
import httpx

def origin(ref):
    if not isinstance(ref,str) or not re.fullmatch(r"[a-z]{20}",ref):raise ValueError("Invalid project reference")
    return "https://"+ref+".supabase.co/auth/v1"

def valid_key(key):
    return isinstance(key,str) and re.fullmatch(r"sb_publishable_[A-Za-z0-9_-]{12,200}",key) is not None

def smoke(client,ref,key,email,password,*,confirmed=False):
    outcome={"unauthenticatedRejected":False,"passwordSignIn":False,"verifiedUser":False,"localLogout":False,"refreshRejectedAfterLogout":False,"unexpectedRefreshCleanup":False,"productionEnabled":False,"uploadAuthorized":False}
    if confirmed is not True or not valid_key(key) or not isinstance(email,str) or not 3<=len(email)<=254 or "@" not in email or not isinstance(password,str) or not 1<=len(password)<=1024:return outcome
    base=origin(ref);access=None;refresh=None
    def call(method,path,body=None,bearer=None):
        headers={"apikey":key,"Accept":"application/json"}
        if bearer:headers["Authorization"]="Bearer "+bearer
        # No redirects or automatic retries. Never expose response bodies.
        with client.stream(method,base+path,headers=headers,json=body,follow_redirects=False) as response:
            status=response.status_code
            if status!=200:return status,None
            raw=bytearray()
            for part in response.iter_bytes():
                raw.extend(part)
                if len(raw)>65536:raise ValueError("Response too large")
            return status,json.loads(raw)
    try:
        status,_=call("GET","/user")
        outcome["unauthenticatedRejected"]=status in (401,403)
        if not outcome["unauthenticatedRejected"]:return outcome
        status,data=call("POST","/token?grant_type=password",{"email":email,"password":password})
        if status!=200 or not isinstance(data,dict):return outcome
        candidate=data.get("access_token")
        if isinstance(candidate,str) and 20<=len(candidate)<=8192 and re.fullmatch(r"[A-Za-z0-9_.-]+",candidate):access=candidate
        candidate=data.get("refresh_token")
        if isinstance(candidate,str) and 10<=len(candidate)<=2048 and re.fullmatch(r"[A-Za-z0-9_-]+",candidate):refresh=candidate
        if not access or not refresh or data.get("token_type","").lower()!="bearer":return outcome
        outcome["passwordSignIn"]=True
        status,user=call("GET","/user",bearer=access)
        login_user=data.get("user")
        outcome["verifiedUser"]=bool(status==200 and isinstance(user,dict) and isinstance(login_user,dict) and isinstance(user.get("id"),str) and user["id"]==login_user.get("id") and user.get("email_confirmed_at") and user.get("is_anonymous") is False)
    except Exception:pass
    finally:
        if access:
            try:
                status,_=call("POST","/logout?scope=local",bearer=access)
                outcome["localLogout"]=status==204
            except Exception:pass
        # Do not exchange refresh token if logout failed; do not retry an ambiguous logout.
        # This is one negative check on a dedicated disposable test session, not a normal app flow.
        if outcome["localLogout"] and refresh:
            try:
                status,renewed=call("POST","/token?grant_type=refresh_token",{"refresh_token":refresh})
                outcome["refreshRejectedAfterLogout"]=status in (400,401,403)
                # A surprising successful refresh is a failed qualification, even if cleanup works.
                if status==200 and isinstance(renewed,dict):
                    new_access=renewed.get("access_token")
                    if isinstance(new_access,str) and 20<=len(new_access)<=8192 and re.fullmatch(r"[A-Za-z0-9_.-]+",new_access):
                        cleanup_status,_=call("POST","/logout?scope=local",bearer=new_access)
                        outcome["unexpectedRefreshCleanup"]=cleanup_status==204
            except Exception:pass
    return outcome

def main():
    parser=argparse.ArgumentParser(description="BFit owner-only Auth smoke; dedicated sandbox user only")
    parser.add_argument("--project-ref",required=True)
    args=parser.parse_args()
    try:
        base=origin(args.project_ref)
        print("Target:",base)
        if input("Confirm this is the separate BFit sandbox with a dedicated test user (type SANDBOX): ")!="SANDBOX":return 2
        key=getpass.getpass("Publishable key (sb_publishable_... only): ")
        if not valid_key(key):print("Only modern publishable keys accepted.");return 2
        email=input("Dedicated sandbox test-user email: ").strip()
        password=getpass.getpass("Dedicated test-user password (not platform password): ")
        with httpx.Client(timeout=httpx.Timeout(10.0),follow_redirects=False,trust_env=False) as client:
            outcome=smoke(client,args.project_ref,key,email,password,confirmed=True)
        print(json.dumps(outcome,indent=2))
        if not outcome["localLogout"] or not outcome["refreshRejectedAfterLogout"]:print("Check sandbox Auth sessions in dashboard if sign-in was attempted; do not retry automatically.")
        return 0 if all(outcome[k] for k in ("unauthenticatedRejected","passwordSignIn","verifiedUser","localLogout","refreshRejectedAfterLogout")) else 1
    except (Exception,KeyboardInterrupt):
        print("Smoke test stopped. No credential details recorded. Check sandbox sessions if sign-in was attempted.")
        return 1
if __name__=="__main__":raise SystemExit(main())
