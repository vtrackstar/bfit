"""Actual sandbox HTTPS smoke, not a mock. No customer data or privileged keys.
Never emit tokens, credentials, user identifiers, bodies, or raw exceptions.
The positive stage requires a dedicated, preverified fictional test account.
"""
import hashlib,json,os,re,ssl,sys,uuid,urllib.request,urllib.error
from pathlib import Path

BASE="https://plymigufepnnlzgybpuh.supabase.co"
KEY="sb_publishable_Yxmfhv1caCkF68bmulXYEA_jkvaxCuA"  # Public client key, not a credential for privileged access.
AUTH=BASE+"/auth/v1"
EDGE=BASE+"/functions/v1/bfit-auth-qualification"
PREFLIGHT=BASE+"/functions/v1/bfit-history-preflight"
NATIVE_PREFLIGHT=BASE+"/functions/v1/bfit-history-native-preflight"
SESSION=BASE+"/rest/v1/rpc/bfit_qa_session_active"
SYNC=BASE+"/rest/v1/rpc/bfit_qa_sync_probe"
NATIVE=BASE+"/rest/v1/rpc/bfit_qa_native_probe"
ENROLL=BASE+"/rest/v1/rpc/bfit_account_enroll"
CONSENT=BASE+"/rest/v1/rpc/bfit_account_initialize_consent"
CONTROL=BASE+"/rest/v1/rpc/bfit_account_control"
HISTORY_LINK=BASE+"/rest/v1/rpc/bfit_qa_history_link"
HISTORY_READ=BASE+"/rest/v1/rpc/bfit_qa_history_read"
HISTORY_APPEND=BASE+"/rest/v1/rpc/bfit_qa_history_append"
HISTORY_EXPORT=BASE+"/rest/v1/rpc/bfit_qa_history_export"
RESTORE=BASE+"/rest/v1/rpc/bfit_qa_restore_review"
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
    require(url in (AUTH+"/user",AUTH+"/token?grant_type=password",AUTH+"/token?grant_type=refresh_token",AUTH+"/logout?scope=local",EDGE,PREFLIGHT,NATIVE_PREFLIGHT,SESSION,SYNC,NATIVE,ENROLL,CONSENT,CONTROL,HISTORY_LINK,HISTORY_READ,HISTORY_APPEND,HISTORY_EXPORT,RESTORE),"fixed-destination")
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
            limit=1048576 if url in (NATIVE,HISTORY_READ,HISTORY_EXPORT,RESTORE) else MAX
            raw=resp.read(limit+1);require(len(raw)<=limit,"response-bound")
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

def control_packet(a,op="inspect",state=None,explicit=None):
    return {"p_account":a,"p_operation":op,"p_identity_revision":None if state is None else state["identityRevision"],"p_consent_revision":None if state is None else state["consentRevision"],"p_epoch":None if state is None else state["epoch"],"p_explicit":op!="inspect" if explicit is None else explicit}

def control_call(token,a,op="inspect",state=None,explicit=None):
    return request("POST",CONTROL,token=token,payload=control_packet(a,op,state,explicit),read=True)

def control_state(token,a):
    code,v=control_call(token,a)
    require(code==200 and isinstance(v,dict) and v.get("status")=="account-state" and v.get("releaseAdmission") is False and v.get("uploadAuthorized") is False,"control-inspect")
    return v

def control_step(token,a,op,state,life,enabled):
    expected=dict(status="control-applied",lifecycle=life,identityRevision=state["identityRevision"]+1,consentRevision=state["consentRevision"]+1,epoch=state["epoch"]+1,enabled=enabled,uploadAuthorized=False,releaseAdmission=False)
    require(control_call(token,a,op,state)==(200,expected),"control-"+op)
    after=control_state(token,a)
    require(after==dict(expected,status="account-state"),"control-readback-"+op)
    return after

def qa_increment(token,aid):
    # One fixed, repeatable fictional completion, never auto-select another.
    key="bfit-weekend-warrior-v1";visit="1-1"
    rid="9f03e305-4360-4dcf-8e21-1b0c44925fd8"
    def compact(x):return json.dumps(x,ensure_ascii=False,separators=(",",":"),allow_nan=False)
    def hash_raw(x):return hashlib.sha256(x.encode("utf-8")).hexdigest()
    def read(t):
        code,v=request("POST",HISTORY_READ,token=t,payload={"p_account":aid},read=True)
        require(code==200 and isinstance(v,dict) and v.get("status")=="readback" and v.get("releaseAdmission") is False and v.get("digest")==hash_raw(v["payload"]),"increment-read")
        return v
    def call(t,s,payload,*,rev=1,digest=None,account=None,intent=rid,explicit=True):
        return request("POST",HISTORY_APPEND,token=t,payload={"p_account":account or aid,"p_intent":intent,"p_expected_revision":rev,"p_expected_digest":digest,"p_identity_revision":s["identityRevision"],"p_consent_revision":s["consentRevision"],"p_epoch":s["epoch"],"p_payload":payload,"p_explicit":explicit},read=True)
    initial=control_state(token,aid)
    require(initial["lifecycle"]=="active" and initial["enabled"] is False,"increment-disabled-baseline")
    try:
        enabled=control_step(token,aid,"enable-sync",initial,"active",True)
        latest=read(token);require(latest["revision"] in (1,2),"increment-fixture-revision")
        rows=json.loads(latest["payload"])
        require(len(rows)==9 and len({x[0] for x in rows})==9,"increment-inventory")
        old=json.loads(dict(rows)[key]);entry=old["logs"][visit]
        require(entry["note"]=="" and not entry.get("interrupted") and entry["done"] is (latest["revision"]==2),"increment-blank-visit")
        def variant(done,invalid=False):
            r=json.loads(latest["payload"]);v=json.loads(dict(r)[key]);v["logs"][visit]["done"]=done
            if invalid:v["logs"][visit]["note"]="Fictional unauthorized edit"
            return compact([[k,compact(v) if k==key else raw] for k,raw in r])
        parent=variant(False);candidate=variant(True);base=hash_raw(parent);target=hash_raw(candidate)
        require(latest["payload"]==(parent if latest["revision"]==1 else candidate),"increment-exact-native-serialization")
        expected={"revision":2,"digest":target,"releaseAdmission":False}
        for t in (None,"a.b.c"):
            code,_=call(t,enabled,candidate,digest=base);require(code in (401,403),"increment-unauthorized")
        require(call(token,initial,candidate,digest=base)==(200,HOLD),"increment-stale-consent")
        require(call(token,enabled,candidate,digest=base,explicit=False)==(200,HOLD),"increment-explicit")
        require(call(token,enabled,candidate,digest=base,account=str(uuid.uuid4()))==(200,HOLD),"increment-foreign")
        require(call(token,enabled,candidate,digest="0"*64)==(200,HOLD),"increment-wrong-parent")
        require(call(token,enabled,variant(True,True),digest=base)==(200,HOLD),"increment-unrelated-edit")
        require(call(token,enabled,parent,digest=base)==(200,HOLD),"increment-no-change")
        require(call(token,enabled,candidate,digest=base)==(200,{"status":"committed" if latest["revision"]==1 else "replay-noop",**expected}),"increment-commit")
        require(call(token,enabled,candidate,digest=base)==(200,{"status":"replay-noop",**expected}),"increment-replay")
        require(call(token,enabled,candidate,digest=base,intent=str(uuid.uuid4()))==(200,HOLD),"increment-stale-competing")
        require(read(token)=={"status":"readback","payload":candidate,**expected},"increment-exact-readback")
        paused=control_step(token,aid,"pause",enabled,"paused",False)
        require(call(token,paused,candidate,digest=base)==(200,HOLD),"increment-paused")
        def export(t,s,account=None,explicit=True):
            return request("POST",HISTORY_EXPORT,token=t,payload={"p_account":account or aid,"p_identity_revision":s["identityRevision"],"p_consent_revision":s["consentRevision"],"p_epoch":s["epoch"],"p_explicit":explicit},read=True)
        for t in (None,"a.b.c"):
            code,_=export(t,paused);require(code in (401,403),"export-unauthorized")
        require(export(token,enabled)==(200,HOLD),"export-stale")
        require(export(token,paused,explicit=False)==(200,HOLD),"export-explicit")
        require(export(token,paused,account=str(uuid.uuid4()))==(200,HOLD),"export-foreign")
        export_value={"status":"export-ready","format":"bfit-qa-training-history-v1","scope":"synchronized-training-history-only","highWater":2,"records":[{"revision":1,"digest":base,"payload":parent},{"revision":2,"digest":target,"payload":candidate}],"completeAccountExport":False,"localRecordsChanged":False,"releaseAdmission":False}
        require(export(token,paused)==(200,export_value),"export-paused-exact-chain")
        resumed=control_step(token,aid,"resume",paused,"active",False)
        require(export(token,resumed)==(200,export_value),"export-disabled-exact-chain")
        print("HOSTED_DURABLE_EXPORT_PASS; paused=true; sync_disabled=true; exact_chain=true; release_admission=false")
        require(call(token,resumed,candidate,digest=base)==(200,HOLD),"increment-resume-disabled")
        require(request("POST",HISTORY_READ,token=token,payload={"p_account":aid},read=True)==(200,HOLD),"increment-disabled-read")
        print("HOSTED_DURABLE_INCREMENT_PASS; native_weekend_completion=true; immutable_parent=true; replay_noop=true; conflicting_intent_denied=true; exact_readback=true; release_admission=false")
        return call,enabled,candidate,base,export,resumed
    finally:
        current=control_state(token,aid)
        if current["lifecycle"]=="active" and current["enabled"]:
            current=control_step(token,aid,"pause",current,"paused",False)
        if current["lifecycle"]=="paused":
            control_step(token,aid,"resume",current,"active",False)

def qa_restore(token,aid,payload,email,password):
    device=str(uuid.uuid4());observed=hashlib.sha256(b"fictional-empty-destination-observation").hexdigest();digest=hashlib.sha256(payload.encode("utf-8")).hexdigest()
    def call(t,s,op="preview",handle=None,explicit=None,account=None,observation=None,dev=None,head=None):
        return request("POST",RESTORE,token=t,payload={"p_account":account or aid,"p_operation":op,"p_identity_revision":s["identityRevision"],"p_consent_revision":s["consentRevision"],"p_epoch":s["epoch"],"p_revision":2,"p_digest":head or digest,"p_device":dev or device,"p_observation_digest":observation or observed,"p_handle":handle,"p_explicit":op!="preview" if explicit is None else explicit},read=True)
    initial=control_state(token,aid);require(initial["lifecycle"]=="active" and initial["enabled"] is False,"restore-initial")
    second=None
    try:
        require(call(token,initial)==(200,HOLD),"restore-disabled")
        enabled=control_step(token,aid,"enable-sync",initial,"active",True)
        for t in (None,"a.b.c"):
            code,_=call(t,enabled);require(code in (401,403),"restore-unauthorized")
        require(call(token,enabled,account=str(uuid.uuid4()))==(200,HOLD),"restore-foreign")
        require(call(token,enabled,head="0"*64)==(200,HOLD),"restore-stale-head")
        def preview(s):
            code,v=call(token,s)
            require(code==200 and isinstance(v,dict) and isinstance(v.get("reviewDigest"),str) and re.fullmatch("[0-9a-f]{64}",v["reviewDigest"]) and v=={"status":"restore-preview","reviewDigest":v["reviewDigest"],"revision":2,"digest":digest,"recordCount":9,"expiresInSeconds":120,"destinationVerified":False,"restoreAuthorized":False,"releaseAdmission":False},"restore-preview")
            return v["reviewDigest"]
        old=preview(enabled);handle=preview(enabled);require(old!=handle,"restore-nonce")
        require(call(token,enabled,"confirm",old)==(200,HOLD),"restore-superseded")
        require(call(token,enabled,"confirm",handle,explicit=False)==(200,HOLD),"restore-explicit")
        require(call(token,enabled,"confirm",handle,observation="f"*64)==(200,HOLD),"restore-changed-observation")
        require(call(token,enabled,"confirm",handle,dev=str(uuid.uuid4()))==(200,HOLD),"restore-changed-device")
        code,s=request("POST",AUTH+"/token?grant_type=password",payload={"email":email,"password":password},read=True)
        require(code==200 and isinstance(s,dict) and isinstance(s.get("access_token"),str),"restore-second-login")
        second=s["access_token"]
        require(second!=token and request("POST",SESSION,token=second,payload={},read=True)==(200,True),"restore-second-session")
        require(call(second,enabled,"confirm",handle)==(200,HOLD),"restore-session-binding")
        code,_=request("POST",AUTH+"/logout?scope=local",token=second);require(code in (200,204),"restore-second-logout");second=None
        require(call(token,enabled,"cancel",handle)==(200,{"status":"restore-review-cancelled","releaseAdmission":False}),"restore-cancel")
        require(call(token,enabled,"confirm",handle)==(200,HOLD),"restore-cancel-replay")
        handle=preview(enabled)
        paused=control_step(token,aid,"pause",enabled,"paused",False)
        require(call(token,paused,"confirm",handle)==(200,HOLD),"restore-paused")
        resumed=control_step(token,aid,"resume",paused,"active",False)
        again=control_step(token,aid,"enable-sync",resumed,"active",True)
        require(call(token,again,"confirm",handle)==(200,HOLD),"restore-epoch-fence")
        handle=preview(again)
        expected={"status":"restore-copy-reviewed","record":{"revision":2,"digest":digest,"payload":payload},"destinationVerified":False,"localRecordsChanged":False,"restoreAuthorized":False,"applyAuthorized":False,"trainingAuthorized":False,"releaseAdmission":False}
        require(call(token,again,"confirm",handle)==(200,expected),"restore-confirm-exact")
        require(call(token,again,"confirm",handle)==(200,HOLD),"restore-confirm-replay")
        print("HOSTED_RESTORE_REVIEW_PASS; current_chain=true; separate_session_denied=true; cancellation=true; stale_epoch_denied=true; one_time=true; restore_authorized=false")
        return call,again,handle
    finally:
        if second:
            code,_=request("POST",AUTH+"/logout?scope=local",token=second);require(code in (200,204),"restore-second-cleanup")
        s=control_state(token,aid)
        if s["lifecycle"]=="active" and s["enabled"]:s=control_step(token,aid,"pause",s,"paused",False)
        if s["lifecycle"]=="paused":control_step(token,aid,"resume",s,"active",False)

def qa_deletion_request(token,aid,append_call,payload,parent,export_call,restore_call):
    # QA request fence only. No deletion or erasure is executed.
    initial=control_state(token,aid)
    require(initial["lifecycle"]=="active" and not initial["enabled"],"deletion-initial")
    try:
        before=control_step(token,aid,"enable-sync",initial,"active",True)
        require(control_call(token,aid,"request-deletion",before,False)==(200,HOLD),"deletion-explicit")
        require(control_call(token,aid,"request-deletion",initial)==(200,HOLD),"deletion-stale")
        require(control_call(token,str(uuid.uuid4()),"request-deletion",before)==(200,HOLD),"deletion-foreign")
        for t in (None,"a.b.c"):
            code,_=control_call(t,aid,"request-deletion",before)
            require(code in (401,403),"deletion-unauthorized")
        pending=control_step(token,aid,"request-deletion",before,"deletion-review",False)
        for op in ("enable-sync","pause","resume","request-deletion"):
            require(control_call(token,aid,op,pending)==(200,HOLD),"deletion-fence-"+op)
        require(request("POST",ENROLL,token=token,payload={"p_explicit":True},read=True)==(200,HOLD),"deletion-reenroll")
        require(request("POST",HISTORY_READ,token=token,payload={"p_account":aid},read=True)==(200,HOLD),"deletion-read")
        require(append_call(token,pending,payload,digest=parent)==(200,HOLD),"deletion-write")
        require(export_call(token,pending)==(200,HOLD),"deletion-export")
        require(restore_call(token,pending)==(200,HOLD),"deletion-restore")
        require(control_call(token,aid,"cancel-qa-deletion",pending,False)==(200,HOLD),"deletion-reset-explicit")
        paused=control_step(token,aid,"cancel-qa-deletion",pending,"paused",False)
        require(control_call(token,aid,"cancel-qa-deletion",pending)==(200,HOLD),"deletion-reset-replay")
        resumed=control_step(token,aid,"resume",paused,"active",False)
        after=control_step(token,aid,"enable-sync",resumed,"active",True)
        code,v=request("POST",HISTORY_READ,token=token,payload={"p_account":aid},read=True)
        require(code==200 and v=={"status":"readback","revision":2,"digest":hashlib.sha256(payload.encode("utf-8")).hexdigest(),"payload":payload,"releaseAdmission":False},"deletion-history-retained")
        print("HOSTED_DELETION_REQUEST_FENCE_PASS; explicit=true; history_retained=true; qa_reset_only=true; erasure=false; release_admission=false")
        return pending
    finally:
        s=control_state(token,aid)
        if s["lifecycle"]=="deletion-review":s=control_step(token,aid,"cancel-qa-deletion",s,"paused",False)
        if s["lifecycle"]=="active" and s["enabled"]:s=control_step(token,aid,"pause",s,"paused",False)
        if s["lifecycle"]=="paused":control_step(token,aid,"resume",s,"active",False)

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
    for t in (None,"a.b.c"):
        for url,payload in ((ENROLL,{"p_explicit":True}),(CONSENT,{"p_account":str(uuid.uuid4())})):
            code,_=request("POST",url,token=t,payload=payload)
            require(code in (401,403),"account-rpc-unauthorized")
    for t in (None,"a.b.c"):
        code,_=control_call(t,str(uuid.uuid4()))
        require(code in (401,403),"control-unauthorized")
    print("HOSTED_NEGATIVE_PASS")

def native_preflight(token,packet):
    return request("POST",NATIVE_PREFLIGHT,token=token,payload=packet,read=True)

def qualify_native_preflight(token,aid,packet,state,expected_payload):
    # Separate read-only endpoint. The legacy preflight remains unchanged.
    # Called only within the existing serialized disposable-account smoke,
    # while explicit sync consent is active. Parent finally restores consent.
    require(state["lifecycle"]=="active" and state["enabled"] is True,"native-preflight-consent")
    before=request("POST",HISTORY_READ,token=token,payload={"p_account":aid},read=True)
    require(before[0]==200 and before[1].get("status")=="readback" and before[1].get("revision")==packet["revision"] and before[1].get("digest")==packet["digest"] and before[1].get("payload")==expected_payload,"native-preflight-anchor")
    expected={"status":"hosted-preflight-reviewed","sessionVerified":True,"historyVerified":True,"nativeSemanticsVerified":True,"uploadAuthorized":False,"releaseAdmission":False}
    for _ in range(2):
        require(native_preflight(token,packet)==(200,expected),"native-preflight-exact-positive")
    for bad in (dict(packet,account=str(uuid.uuid4())),dict(packet,digest="0"*64),dict(packet,revision=1)):
        require(native_preflight(token,bad)[0]==409,"native-preflight-mismatch")
    for bad in (dict(packet,verified=True),dict(packet,revision=0),dict(packet,digest="malformed"),{"account":aid}):
        require(native_preflight(token,bad)[0]==400,"native-preflight-shape")
    for t in (None,"a.b.c"):
        require(native_preflight(t,packet)[0] in (401,403),"native-preflight-unauthorized")
    require(request("POST",HISTORY_READ,token=token,payload={"p_account":aid},read=True)==before,"native-preflight-history-unchanged")
    require(control_state(token,aid)==state,"native-preflight-control-unchanged")
    print("HOSTED_NATIVE_READONLY_PREFLIGHT_PASS; native_semantics=true; repeat=true; history_unchanged=true; writes=false")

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
        require(request("POST",ENROLL,token=token,payload={"p_explicit":False},read=True)==(200,HOLD),"enrollment-explicit")
        code,enrolled=request("POST",ENROLL,token=token,payload={"p_explicit":True},read=True)
        print("actual-account-enrollment: HTTP "+str(code),flush=True)
        require(code==200 and isinstance(enrolled,dict),"enrollment-response")
        aid=enrolled.get("accountId")
        require(isinstance(aid,str) and str(uuid.UUID(aid))==aid,"enrollment-account-id")
        require(enrolled=={"status":"account-ready","accountId":aid,"revision":enrolled.get("revision"),"uploadAuthorized":False,"releaseAdmission":False} and type(enrolled.get("revision")) is int and enrolled["revision"]>=1,"enrollment-boundary")
        require(request("POST",ENROLL,token=token,payload={"p_explicit":True},read=True)==(200,enrolled),"enrollment-idempotent")
        require(request("POST",CONSENT,token=token,payload={"p_account":str(uuid.uuid4())},read=True)==(200,HOLD),"consent-foreign-account")
        expected_consent={"status":"consent-initialized","enabled":False,"revision":0,"epoch":1,"releaseAdmission":False}
        if enrolled["revision"]==1:
            for _ in range(2):
                code,v=request("POST",CONSENT,token=token,payload={"p_account":aid},read=True)
                print("actual-disabled-consent: HTTP "+str(code),flush=True)
                require(code==200 and v==expected_consent,"consent-initialization")
        initial=control_state(token,aid)
        require(initial["lifecycle"]=="active" and initial["enabled"] is False,"default-disabled-consent")
        require(control_call(token,str(uuid.uuid4()))==(200,HOLD),"control-foreign-account")
        require(control_call(token,aid,"enable-sync",initial,False)==(200,HOLD),"control-explicit")
        try:
            active_state=control_step(token,aid,"enable-sync",initial,"active",True)
            require(control_call(token,aid,"pause",initial)==(200,HOLD),"control-stale")
            paused=control_step(token,aid,"pause",active_state,"paused",False)
            require(control_call(token,aid,"enable-sync",paused)==(200,HOLD),"control-paused")
            resumed=control_step(token,aid,"resume",paused,"active",False)
            require(control_call(token,aid,"resume",paused)==(200,HOLD),"control-replay")
            print("actual-consent-enable-pause-resume-stale-fences: passed")
        finally:
            current=control_state(token,aid)
            if current["lifecycle"]=="active" and current["enabled"]:
                current=control_step(token,aid,"pause",current,"paused",False)
            if current["lifecycle"]=="paused":
                control_step(token,aid,"resume",current,"active",False)
        print("actual-enrollment-idempotent-and-disabled-consent: passed")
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
        append_call,append_state,append_payload,append_parent,export_call,export_state=qa_increment(token,aid)
        # Hosted read-only preflight qualification uses current live history.
        packet={"account":aid,"revision":2,"digest":hashlib.sha256(append_payload.encode("utf-8")).hexdigest()}
        def preflight(t,q=packet):
            return request("POST",PREFLIGHT,token=t,payload=q,read=True)
        for t in (None,"a.b.c"):
            code,_=preflight(t);require(code in (401,403),"preflight-unauthorized")
        code,_=preflight(token);require(code==409,"preflight-disabled")
        state=control_state(token,aid)
        try:
            state=control_step(token,aid,"enable-sync",state,"active",True)
            require(preflight(token)==(200,{"status":"hosted-preflight-reviewed","sessionVerified":True,"historyVerified":True,"nativeSemanticsVerified":False,"uploadAuthorized":False,"releaseAdmission":False}),"preflight-readonly")
            for bad in (dict(packet,account=str(uuid.uuid4())),dict(packet,digest="0"*64),dict(packet,revision=1)):
                code,_=preflight(token,bad);require(code==409,"preflight-mismatch")
            code,_=preflight(token,dict(packet,verified=True));require(code==400,"preflight-extra")
            qualify_native_preflight(token,aid,packet,state,append_payload)
        finally:
            state=control_state(token,aid)
            if state["lifecycle"]=="active" and state["enabled"]:state=control_step(token,aid,"pause",state,"paused",False)
            if state["lifecycle"]=="paused":control_step(token,aid,"resume",state,"active",False)
        require(native_preflight(token,packet)[0]==409,"native-preflight-disabled-after")
        print("HOSTED_READONLY_PREFLIGHT_PASS; current_session=true; exact_history=true; native_semantics=false; writes=false")

        restore_call,restore_state,restore_handle=qa_restore(token,aid,append_payload,email,password)
        deletion_state=qa_deletion_request(token,aid,append_call,append_payload,append_parent,export_call,restore_call)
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
        require(native_preflight(token,packet)[0] in (401,403),"native-preflight-revoked")
        code,v=sync_call(token,rid)
        require((code==200 and v==HOLD) or code in (401,403),"revoked-sync-write")
        print("actual-sync-after-logout: denied")
        for url,payload in ((ENROLL,{"p_explicit":True}),(CONSENT,{"p_account":aid})):
            code,v=request("POST",url,token=token,payload=payload,read=True)
            require((code==200 and v==HOLD) or code in (401,403),"revoked-account-operation")
        code,v=control_call(token,aid)
        require((code==200 and v==HOLD) or code in (401,403),"revoked-control-operation")
        code,v=append_call(token,append_state,append_payload,digest=append_parent)
        require((code==200 and v==HOLD) or code in (401,403),"increment-revoked-session")
        code,v=export_call(token,export_state)
        require((code==200 and v==HOLD) or code in (401,403),"export-revoked-session")
        code,v=restore_call(token,restore_state,"confirm",restore_handle)
        require((code==200 and v==HOLD) or code in (401,403),"restore-revoked-session")
        code,v=control_call(token,aid,"cancel-qa-deletion",deletion_state)
        require((code==200 and v==HOLD) or code in (401,403),"deletion-revoked")
        print("actual-account-operations-after-logout: denied")
        print("HOSTED_POSITIVE_PASS; session_gate_verified=true; release_admission=false")
    finally:
        if token and probe_started:
            try:sync_call(token,rid,"cleanup")
            except Exception:pass
        if token and not logout_ok:
            code,_=request("POST",AUTH+"/logout?scope=local",token=token)
            require(code in (200,204),"cleanup-unconfirmed")

def native_positive():
    require(os.environ.get("CI")=="true" and os.environ.get("BFIT_HOSTED_NATIVE_CAPTURE")=="1","native-ci-only")
    email=os.environ.pop("BFIT_SANDBOX_TEST_EMAIL","");password=os.environ.pop("BFIT_SANDBOX_TEST_PASSWORD","")
    require(email=="bfit-qa-test@example.com" and len(password)>=16,"native-test-credentials")
    temp=os.environ.get("RUNNER_TEMP","");require(bool(temp),"native-temp")
    path=Path(temp)/"bfit-native-qa-rows.json"
    require(path.is_file() and not path.is_symlink(),"native-capture-file")
    with path.open("rb") as f:raw=f.read(262145)
    require(1<=len(raw)<=262144,"native-input-bound")
    payload=raw.decode("utf-8");rows=json.loads(payload)
    keys={"bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1","bfit-glutes-v1","bfit-mobility-draft-v1","bfit.conditioning.public.v1","bfit-50plus-v1","bfit-weekend-warrior-v1"}
    require(isinstance(rows,list) and len(rows)==9 and all(isinstance(x,list) and len(x)==2 and isinstance(x[0],str) and isinstance(x[1],str) for x in rows),"native-row-shape")
    require({x[0] for x in rows}==keys,"native-keys")
    for k,v in rows:
        obj=json.loads(v);require(isinstance(obj,dict) or (k=="bfit-mobility-draft-v1" and isinstance(obj,list)),"native-value-shape")
    h=hashlib.sha256(raw).hexdigest();rid=str(uuid.uuid4());sessions=[];active=[];started=False;aid=None;control_started=False
    durable=os.environ.get("BFIT_HOSTED_DURABLE_LINK")=="1"
    def history_read(t,a):
        return request("POST",HISTORY_READ,token=t,payload={"p_account":a},read=True)
    def history_link(t,a,r,s,explicit=True):
        return request("POST",HISTORY_LINK,token=t,payload={"p_account":a,"p_request":r,"p_identity_revision":s["identityRevision"],"p_consent_revision":s["consentRevision"],"p_epoch":s["epoch"],"p_explicit":explicit},read=True)
    def call(t,op="commit",r=rid,rev=0,p=None):
        return request("POST",NATIVE,token=t,payload={"p_operation":op,"p_request_id":r,"p_expected_revision":rev,"p_payload":p},read=True)
    def login():
        code,s=request("POST",AUTH+"/token?grant_type=password",payload={"email":email,"password":password},read=True)
        require(code==200 and s,"native-login")
        t=s.get("access_token");r=s.get("refresh_token")
        require(isinstance(t,str) and isinstance(r,str) and bool(r),"native-tokens")
        sessions.append((t,r));active.append(t)
        code,u=request("GET",AUTH+"/user",token=t,read=True)
        require(code==200 and u and u.get("email")==email and u.get("role")=="authenticated" and u.get("is_anonymous") is False and u.get("email_confirmed_at"),"native-identity")
        require(request("POST",SESSION,token=t,payload={},read=True)==(200,True),"native-session-active")
        return t
    def logout(t):
        code,_=request("POST",AUTH+"/logout?scope=local",token=t)
        require(code in (200,204),"native-logout")
        active.remove(t)
        r=next(r for a,r in sessions if a==t)
        code,_=request("POST",AUTH+"/token?grant_type=refresh_token",payload={"refresh_token":r})
        require(code in (400,401,403),"native-refresh-revoked")
    expected={"revision":1,"digest":h,"releaseAdmission":False}
    try:
        for t in (None,"a.b.c"):
            code,_=call(t,p=payload);require(code in (401,403),"native-unauthorized")
        first=login()
        if durable:
            code,enrolled=request("POST",ENROLL,token=first,payload={"p_explicit":True},read=True)
            require(code==200 and isinstance(enrolled,dict) and enrolled.get("status")=="account-ready","durable-account")
            aid=enrolled["accountId"]
            initial=control_state(first,aid)
            require(initial["lifecycle"]=="active" and initial["enabled"] is False,"durable-disabled-baseline")
            require(history_read(first,aid)==(200,HOLD),"durable-disabled-read")
            require(history_link(first,aid,rid,initial)==(200,HOLD),"durable-disabled-link")
            control_started=True
            enabled=control_step(first,aid,"enable-sync",initial,"active",True)
            require(history_read(first,aid)==(200,{"status":"no-history","releaseAdmission":False}),"durable-empty-destination")
            require(history_link(first,aid,rid,enabled)==(200,HOLD),"durable-missing-probe")
            for t in (None,"a.b.c"):
                for code,_ in (history_read(t,aid),history_link(t,aid,rid,enabled)):
                    require(code in (401,403),"durable-unauthorized")
        require(call(first,p="[]")== (200,HOLD),"native-invalid-shape")
        require(call(first,rev=1,p=payload)==(200,HOLD),"native-stale-revision")
        started=True
        require(call(first,p=payload)==(200,{"status":"committed",**expected}),"native-commit")
        require(call(first,p=payload)==(200,{"status":"replay-noop",**expected}),"native-replay")
        require(call(first,p=payload+" ")==(200,HOLD),"native-changed-bytes")
        require(call(first,r=str(uuid.uuid4()),p=payload)==(200,HOLD),"native-conflicting-intent")
        if durable:
            require(history_link(first,aid,rid,enabled,False)==(200,HOLD),"durable-explicit")
            require(history_link(first,aid,rid,initial)==(200,HOLD),"durable-stale-consent")
            require(history_link(first,str(uuid.uuid4()),rid,enabled)==(200,HOLD),"durable-foreign-account")
            require(history_link(first,aid,rid,enabled)==(200,{"status":"committed",**expected}),"durable-first-link")
            require(history_link(first,aid,rid,enabled)==(200,{"status":"replay-noop",**expected}),"durable-first-link-retry")
            require(history_read(first,aid)==(200,{"status":"readback","payload":payload,**expected}),"durable-first-readback")
            print("actual-durable-head-anchor-receipt: passed")
        second=login();require(first!=second,"native-separate-session")
        logout(first)
        code,v=call(first,"read")
        require((code==200 and v==HOLD) or code in (401,403),"native-revoked-read")
        code,v=call(first,p=payload)
        require((code==200 and v==HOLD) or code in (401,403),"native-revoked-write")
        require(call(second,"read",r=str(uuid.uuid4()))==(200,HOLD),"native-wrong-receipt")
        require(call(second,"read")== (200,{"status":"readback","payload":payload,**expected}),"native-exact-second-session-readback")
        require(call(second,"cleanup")== (200,{"status":"cleaned","releaseAdmission":False}),"native-cleanup")
        started=False
        require(call(second,"read")== (200,HOLD),"native-cleanup-readback")
        if durable:
            require(history_read(second,aid)==(200,{"status":"readback","payload":payload,**expected}),"durable-separate-session-after-probe-cleanup")
            require(history_read(second,str(uuid.uuid4()))==(200,HOLD),"durable-foreign-read")
            code,v=history_read(first,aid)
            require((code==200 and v==HOLD) or code in (401,403),"durable-revoked-read")
            code,v=history_link(first,aid,rid,enabled)
            require((code==200 and v==HOLD) or code in (401,403),"durable-revoked-link")
            paused=control_step(second,aid,"pause",enabled,"paused",False)
            require(history_read(second,aid)==(200,HOLD),"durable-paused-read")
            resumed=control_step(second,aid,"resume",paused,"active",False)
            require(history_read(second,aid)==(200,HOLD),"durable-resume-disabled")
            again=control_step(second,aid,"enable-sync",resumed,"active",True)
            require(history_read(second,aid)==(200,{"status":"readback","payload":payload,**expected}),"durable-history-preserved")
            paused=control_step(second,aid,"pause",again,"paused",False)
            control_step(second,aid,"resume",paused,"active",False)
            control_started=False
            print("HOSTED_DURABLE_FIRST_LINK_PASS; exact_nine_records=true; durable_head_anchor_receipt=true; separate_session=true; consent_disabled=true; release_admission=false")
        logout(second)
        print("HOSTED_NATIVE_PASS; exact_nine_records=true; separate_session_readback=true; revoked_access_denied=true; cleanup=true; release_admission=false")
    finally:
        if started:
            for t in reversed(active):
                try:
                    if call(t,"cleanup")== (200,{"status":"cleaned","releaseAdmission":False}):break
                except Exception:pass
        if control_started and aid is not None:
            for t in reversed(active):
                try:
                    s=control_state(t,aid)
                    if s["lifecycle"]=="active" and s["enabled"]:
                        s=control_step(t,aid,"pause",s,"paused",False)
                    if s["lifecycle"]=="paused":control_step(t,aid,"resume",s,"active",False)
                    break
                except Exception:print("HOSTED_DURABLE_CONTROL_CLEANUP_HOLD")
        for t in list(active):
            try:logout(t)
            except Exception:print("HOSTED_NATIVE_CLEANUP_HOLD")
        path.unlink(missing_ok=True)

if __name__=="__main__":
    try:
        require(len(sys.argv)==2 and sys.argv[1] in ("negative","positive","native"),"stage")
        {"negative":negative,"positive":positive,"native":native_positive}[sys.argv[1]]()
    except Hold as e:
        print("HOSTED_QUALIFICATION_HOLD: "+str(e));sys.exit(1)
    except Exception:
        print("HOSTED_QUALIFICATION_HOLD: transport-or-response-error");sys.exit(1)
