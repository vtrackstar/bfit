"""Actual sandbox HTTPS smoke, not a mock. No customer data or privileged keys.
Never emit tokens, credentials, user identifiers, bodies, or raw exceptions.
The positive stage requires a dedicated, preverified fictional test account.
"""
import json,os,re,ssl,sys,uuid,urllib.request,urllib.error

BASE="https://plymigufepnnlzgybpuh.supabase.co"
KEY="sb_publishable_Yxmfhv1caCkF68bmulXYEA_jkvaxCuA"  # Public client key, not a credential for privileged access.
AUTH=BASE+"/auth/v1"
EDGE=BASE+"/functions/v1/bfit-auth-qualification"
SESSION=BASE+"/rest/v1/rpc/bfit_qa_session_active"
SYNC=BASE+"/rest/v1/rpc/bfit_qa_sync_probe"
MARKER={"kind":"fictional-workout-probe","completed":True,"reps":5}
HOLD={"status":"review-required","releaseAdmission":False}
MAX=65536
class Hold(Exception):pass
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):return None
ctx=ssl.create_default_context()
ctx.minimum_version=ssl.TLSVersion.TLSv1_2
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect(),urllib.request.HTTPSHandler(context=ctx))

def require(ok,stage):
    if not ok:raise Hold(stage)

def request(method,url,*,token=None,payload=None,read=False):
    require(url in (AUTH+"/user",AUTH+"/token?grant_type=password",AUTH+"/token?grant_type=refresh_token",AUTH+"/logout?scope=local",EDGE,SESSION,SYNC),"fixed-destination")
    h={"apikey":KEY,"Accept":"application/json","Cache-Control":"no-store"}
    if token is not None:
        require(isinstance(token,str) and len(token)<=8192 and re.fullmatch(r"[A-Za-z0-9_.-]+",token),"token-shape")
        h["Authorization"]="Bearer "+token
    data=None
    if payload is not None:
        h["Content-Type"]="application/json";data=json.dumps(payload).encode()
    req=urllib.request.Request(url,headers=h,data=data,method=method)
    try:
        with opener.open(req,timeout=10) as resp:
            require(resp.geturl()==url,"redirect")
            if not read:return resp.status,None
            require("application/json" in resp.headers.get("Content-Type",""),"content-type")
            raw=resp.read(MAX+1);require(len(raw)<=MAX,"response-bound")
            obj=json.loads(raw);require(type(obj) is bool if url==SESSION else isinstance(obj,dict),"response-shape")
            return resp.status,obj
    except urllib.error.HTTPError as e:
        # Report only recognized gateway classifications, never response contents.
        if url==EDGE:
            try:
                raw=e.read(4097)
                obj=json.loads(raw) if len(raw)<=4096 else {}
                if obj=={"authenticationVerified":False,"sessionRevocationVerified":False,"releaseAdmission":False,"trainingWrites":False}:print("edge application denial envelope",flush=True)
                fields=[obj.get(k) for k in ("code","error_code","message","msg","error")] if isinstance(obj,dict) else []
                known={"missing authorization header","missing authorization","invalid jwt","jwt malformed","invalid token","invalid authorization header","missing bearer token","invalid jwt format","unauthorized","bad request"}
                tags=[v.lower().strip() for v in fields if isinstance(v,str) and v.lower().strip() in known]
                print("edge gateway classification: "+(",".join(tags) if tags else "unclassified"),flush=True)
            except Exception:
                print("edge gateway classification: unavailable",flush=True)
        return e.code,None

def sync_packet(rid,operation="commit",revision=0,marker=None):
    return {"p_operation":operation,"p_request_id":rid,"p_expected_revision":revision,"p_payload":MARKER if marker is None else marker}

def sync_call(token,rid,operation="commit",revision=0,marker=None):
    return request("POST",SYNC,token=token,payload=sync_packet(rid,operation,revision,marker),read=True)

def negative():
    rejected=[]
    for stage,url,method,token in (
        ("auth-no-token",AUTH+"/user","GET",None),
        ("auth-invalid-token",AUTH+"/user","GET","a.b.c"),
        ("edge-no-token",EDGE,"POST",None),
        ("edge-invalid-token",EDGE,"POST","a.b.c")):
        status,_=request(method,url,token=token)
        print(stage+": HTTP "+str(status),flush=True)
        # Gateway may reject a missing Authorization header as malformed (400).
        # Only this exact missing-token case permits 400; invalid tokens must
        # still receive 401/403 and no success response is accepted.
        allowed=(400,401,403) if stage=="edge-no-token" else (401,403)
        if status not in allowed:rejected.append(stage)
        else:print(stage+": denied")
    require(not rejected,"negative-contract:"+",".join(rejected))
    for stage,t in (("session-rpc-no-token",None),("session-rpc-invalid-token","a.b.c")):
        status,_=request("POST",SESSION,token=t,payload={})
        print(stage+": HTTP "+str(status),flush=True)
        require(status in (401,403),"session-rpc-unauthorized")
    for t in (None,"a.b.c"):
        code,_=sync_call(t,str(uuid.uuid4()))
        require(code in (401,403),"sync-unauthorized")
    print("HOSTED_NEGATIVE_PASS")

def positive():
    email=os.environ.pop("BFIT_SANDBOX_TEST_EMAIL","")
    password=os.environ.pop("BFIT_SANDBOX_TEST_PASSWORD","")
    require(bool(email and password),"disposable-credentials-not-configured")
    require(bool(re.fullmatch(r"bfit-qa-[a-z0-9._-]+@example\.(?:com|org|net)",email)),"fictional-email-required")
    require(len(password)>=16,"disposable-password-policy")
    token=None;refresh=None;logout_ok=False;rid=str(uuid.uuid4());probe_started=False
    try:
        code,s=request("POST",AUTH+"/token?grant_type=password",payload={"email":email,"password":password},read=True)
        require(code==200 and s,"login")
        token=s.get("access_token");refresh=s.get("refresh_token")
        require(isinstance(token,str) and isinstance(refresh,str) and bool(refresh),"login-token-shape")
        code,u=request("GET",AUTH+"/user",token=token,read=True)
        require(code==200 and u and u.get("email")==email and u.get("role")=="authenticated" and u.get("is_anonymous") is False and u.get("email_confirmed_at"),"verified-test-account")
        print("actual-password-login: passed")
        code,v=request("POST",EDGE,token=token,read=True)
        print("actual-hosted-endpoint: HTTP "+str(code),flush=True)
        require(code==200 and v=={"authenticationVerified":True,"sessionRevocationVerified":False,"releaseAdmission":False,"trainingWrites":False},"hosted-endpoint")
        print("actual-hosted-endpoint: passed")
        code,active=request("POST",SESSION,token=token,payload={},read=True)
        require(code==200 and active is True,"active-session-row")
        print("actual-session-row-active: passed")
        require(sync_call(token,rid,revision=1)==(200,HOLD),"sync-stale-revision")
        require(sync_call(token,rid,marker={"kind":"not-allowed"})==(200,HOLD),"sync-invalid-marker")
        probe_started=True
        require(sync_call(token,rid)==(200,{"status":"committed","revision":1,"releaseAdmission":False}),"sync-commit")
        require(sync_call(token,rid)==(200,{"status":"replay-noop","revision":1,"releaseAdmission":False}),"sync-idempotence")
        require(sync_call(token,rid,"read")== (200,{"status":"readback","revision":1,"payload":MARKER,"releaseAdmission":False}),"sync-readback")
        require(sync_call(token,str(uuid.uuid4()))==(200,HOLD),"sync-competing-request")
        require(sync_call(token,str(uuid.uuid4()),"read")==(200,HOLD),"sync-foreign-request")
        require(sync_call(token,rid,"cleanup")== (200,{"status":"cleaned","releaseAdmission":False}),"sync-cleanup")
        probe_started=False
        require(sync_call(token,rid,"read")==(200,HOLD),"sync-cleanup-readback")
        print("actual-fictional-sync-commit-readback-replay-conflict-cleanup: passed")
        code,_=request("POST",AUTH+"/logout?scope=local",token=token)
        require(code in (200,204),"logout")
        logout_ok=True
        code,_=request("POST",AUTH+"/token?grant_type=refresh_token",payload={"refresh_token":refresh})
        require(code in (400,401,403),"refresh-revocation")
        print("actual-logout-and-refresh-rejection: passed")
        # Access-token validity may outlive logout. Never confuse this with session row revocation.
        code,_=request("POST",EDGE,token=token)
        require(code in (200,401,403),"post-logout-edge")
        print("post-logout-access-token: "+("still-accepted" if code==200 else "denied"))
        code,active=request("POST",SESSION,token=token,payload={},read=True)
        require((code==200 and active is False) or code in (401,403),"revoked-session-row")
        print("actual-session-after-logout: denied")
        code,v=sync_call(token,rid)
        require((code==200 and v==HOLD) or code in (401,403),"revoked-sync-write")
        print("actual-sync-after-logout: denied")
        print("HOSTED_POSITIVE_PASS; session_gate_verified=true; release_admission=false")
    finally:
        if token and probe_started:
            try:sync_call(token,rid,"cleanup")
            except Exception:pass
        if token and not logout_ok:
            code,_=request("POST",AUTH+"/logout?scope=local",token=token)
            require(code in (200,204),"cleanup-unconfirmed")

if __name__=="__main__":
    try:
        require(len(sys.argv)==2 and sys.argv[1] in ("negative","positive"),"stage")
        (negative if sys.argv[1]=="negative" else positive)()
    except Hold as e:
        print("HOSTED_QUALIFICATION_HOLD: "+str(e));sys.exit(1)
    except Exception:
        print("HOSTED_QUALIFICATION_HOLD: transport-or-response-error");sys.exit(1)
