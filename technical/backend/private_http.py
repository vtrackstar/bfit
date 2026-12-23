"""Loopback/test-only HTTP admission adapter. No login issuer, live records, provider calls, or mutation."""
import hashlib,json,re,secrets,time
from fastapi import FastAPI,Request
from fastapi.responses import JSONResponse,Response
from pathlib import Path
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from starlette.concurrency import run_in_threadpool
from .app_intent import record_admission
from .contracts import Hold

ID=re.compile(r"fixture-[a-z0-9-]{1,62}\Z")
TOKEN=re.compile(r"[a-f0-9]{64}\Z")
ROUTES={"own-log":"GET","own-export":"GET","plan":"GET","check-in":"POST","review":"POST","delivery":"POST"}
COOKIE="__Host-bfit_fixture"
ORIGIN="https://testserver"
MAX_BODY=2048

def ident(v):return isinstance(v,str) and ID.fullmatch(v) is not None
def token(v):return isinstance(v,str) and TOKEN.fullmatch(v) is not None
def equal(a,b):return isinstance(a,str) and isinstance(b,str) and secrets.compare_digest(a.encode(),b.encode())
def strict_object(pairs):
    obj={}
    for k,v in pairs:
        if k in obj:raise ValueError("duplicate key")
        obj[k]=v
    return obj
def exact(x,keys):return isinstance(x,dict) and set(x)==set(keys)

def create_private_app(*,session,resource,evidence,clock=lambda:int(time.time()*1000),fictional=False,record_intents=False,revoke_session=None,progress_source=None,plan_source=None,ui_order=None,fixture_origin=ORIGIN,session_guard_factory=None,artifact_source=None,training_sync_enabled=False,training_sync_review=None,training_sync_ui=False):
    if fictional is not True or not all(callable(x) for x in (session,resource,evidence,clock)):
        raise RuntimeError("Explicit synthetic authorities required")
    if artifact_source is not None and (plan_source is None or not callable(artifact_source)):raise RuntimeError("Synthetic artifact and plan sources required")
    if session_guard_factory is not None and not callable(session_guard_factory):raise RuntimeError("Synthetic session guard required")
    if fixture_origin not in (ORIGIN,"https://127.0.0.1:8766"):raise RuntimeError("Fixture origin only")
    if ui_order is not None and (not ident(ui_order) or progress_source is None or plan_source is None):raise RuntimeError("Explicit synthetic UI sources required")
    if training_sync_ui is True and (training_sync_enabled is not True or not callable(training_sync_review) or session_guard_factory is None):raise RuntimeError("Explicit isolated account UI authorities required")
    app=FastAPI(title="BFit private fixture",docs_url=None,redoc_url=None,openapi_url=None,redirect_slashes=False)
    app.add_middleware(TrustedHostMiddleware,allowed_hosts=["testserver","localhost","127.0.0.1","[::1]"])
    @app.middleware("http")
    async def protection(request,call_next):
        response=await call_next(request)
        response.headers.update({"Cache-Control":"no-store, private","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; frame-ancestors 'none'; base-uri 'none'","Cross-Origin-Resource-Policy":"same-origin"})
        if ((ui_order is not None and request.url.path=="/private-fixture/") or (training_sync_ui is True and request.url.path=="/account-fixture/")) and response.headers.get("content-type","").startswith("text/html"):
            response.headers["Content-Security-Policy"]="default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
        return response
    def reply(status,body):return JSONResponse({"environment":"synthetic","production_enabled":False,**body},status_code=status)
    def deny(status):return reply(status,{"error":{400:"Invalid request",401:"Session unavailable",404:"Resource unavailable",413:"Request too large"}.get(status,"Resource unavailable")})
    def ui_scope(s):
        if not token(s.get("csrf")):return None
        return hashlib.sha256(("fixture-ui-session-v1:"+s["csrf"]).encode()).hexdigest()
    def cookie_key(req):
        cookie_headers=req.headers.getlist("cookie")
        if len(cookie_headers)!=1 or req.url.scheme!="https" or req.url.query:return None
        values=[v for k,sep,v in (p.strip().partition("=") for p in cookie_headers[0].split(";")) if k==COOKIE and sep]
        return values[0] if len(values)==1 and token(values[0]) else None
    def mutation_guard(req,s):
        if session_guard_factory is None:return None
        key=cookie_key(req)
        if key is None:raise PermissionError("Session unavailable")
        guard=session_guard_factory(key,dict(s))
        if not callable(guard):raise PermissionError("Session unavailable")
        return guard
    def authenticate(req,write):
        key=cookie_key(req)
        if key is None:return None
        s=session(key);now=clock()
        if (not isinstance(s,dict) or type(now) is not int or s.get("revoked") is not False
            or type(s.get("expires")) is not int or type(s.get("verifiedAt")) is not int
            or now>=s["expires"] or not 0<=now-s["verifiedAt"]<=300000
            or not ident(s.get("actor")) or not ident(s.get("tenant")) or s.get("role") not in ("client","coach")):return None
        scopes=req.headers.getlist("x-bfit-ui-scope")
        if scopes and (len(scopes)!=1 or not equal(scopes[0],ui_scope(s))):return None
        if write:
            origins=req.headers.getlist("origin");csrf=req.headers.getlist("x-bfit-csrf")
            if origins!=[fixture_origin] or len(csrf)!=1 or not token(csrf[0]) or not equal(csrf[0],s.get("csrf")):return None
        return dict(s)
    async def parse_body(req,write,limit=MAX_BODY):
        if write and req.headers.getlist("content-type")!=["application/json"]:return None,400
        raw=bytearray()
        async for chunk in req.stream():
            if len(raw)+len(chunk)>limit:return None,413
            raw.extend(chunk)
        if not write:return (None,400) if raw else (None,None)
        try:return json.loads(raw.decode("utf-8"),object_pairs_hook=strict_object,parse_constant=lambda x:(_ for _ in ()).throw(ValueError("constant"))),None
        except (ValueError,UnicodeError,RecursionError):return None,400
    if ui_order is not None:
        assets=Path(__file__).with_name("private_ui")
        @app.get("/private-fixture/")
        async def ui_page(req:Request):
            s=await run_in_threadpool(authenticate,req,False)
            if not s:return deny(401)
            if s["role"]!="client":return deny(404)
            return Response((assets/"index.html").read_text(),media_type="text/html")
        @app.get("/private-fixture/{asset}")
        async def ui_asset(asset:str,req:Request):
            s=await run_in_threadpool(authenticate,req,False)
            if not s:return deny(401)
            if s["role"]!="client" or asset not in ("client.mjs","client.css"):return deny(404)
            return Response((assets/asset).read_text(),media_type="text/javascript" if asset.endswith(".mjs") else "text/css")
        @app.get("/v1/private/ui-context")
        async def ui_context(req:Request):
            s=await run_in_threadpool(authenticate,req,False)
            if not s:return deny(401)
            if s["role"]!="client" or not token(s.get("csrf")):return deny(404)
            return reply(200,{"csrf":s["csrf"],"order":ui_order,"scope":ui_scope(s)})
    if plan_source is not None:
        if not callable(plan_source):raise RuntimeError("Synthetic plan source required")
        from .private_plan_access import plan_metadata
        @app.get("/v1/private/plan-metadata/{order_id}")
        async def metadata(order_id:str,req:Request):
            try:
                if not ident(order_id) or req.url.query:return deny(400)
                s=await run_in_threadpool(authenticate,req,False)
                if not s:return deny(401)
                if s["role"]!="client":return deny(404)
                _,error=await parse_body(req,False)
                if error:return deny(error)
                e=await run_in_threadpool(plan_source,s["tenant"],s["actor"],order_id)
                result=plan_metadata(dict(actor=s["actor"],tenant=s["tenant"],role=s["role"],verified=True,fresh=True,online=True),order_id,e)
                if await run_in_threadpool(authenticate,req,False)!=s:return deny(401)
                return reply(200,result)
            except Exception:return deny(404)
    if artifact_source is not None:
        from .private_plan_artifact import artifact_binding,validate_artifact
        @app.get("/v1/private/plan-artifact/{order_id}")
        async def plan_artifact(order_id:str,req:Request):
            try:
                if not ident(order_id) or req.url.query or any(h in req.headers for h in ("range","if-range","if-none-match","if-modified-since","if-match","if-unmodified-since")):return deny(400)
                s=await run_in_threadpool(authenticate,req,False)
                if not s:return deny(401)
                if s["role"]!="client":return deny(404)
                if ui_order is not None and req.headers.getlist("x-bfit-ui-scope")!=[ui_scope(s)]:return deny(401)
                _,error=await parse_body(req,False)
                if error:return deny(error)
                i=dict(actor=s["actor"],tenant=s["tenant"],role=s["role"],verified=True,fresh=True,online=True)
                e=await run_in_threadpool(plan_source,s["tenant"],s["actor"],order_id)
                binding=artifact_binding(i,order_id,e)
                if await run_in_threadpool(authenticate,req,False)!=s:return deny(401)
                artifact=await run_in_threadpool(artifact_source,s["tenant"],s["actor"],order_id,binding["record"],dict(binding["reference"]))
                data=validate_artifact(binding,artifact)
                # Independently resolve current rights after reading bytes; never serve an old cached entitlement.
                e2=await run_in_threadpool(plan_source,s["tenant"],s["actor"],order_id)
                if artifact_binding(i,order_id,e2)!=binding:return deny(404)
                if await run_in_threadpool(authenticate,req,False)!=s:return deny(401)
                return Response(data,media_type="application/octet-stream",headers={"Content-Disposition":'attachment; filename="bfit-fictional-delivery-proof.json"',"X-BFit-Artifact-SHA256":binding["artifactHash"],"X-BFit-Environment":"synthetic","X-BFit-Release-Admission":"false"})
            except Exception:return deny(404)
    if progress_source is not None:
        if not callable(progress_source):raise RuntimeError("Synthetic progress source required")
        from .app_progress import read_summary,record_summary,read_summary_receipt,fields_valid,METRICS,recovery_operation
        def identity(s):
            return dict(actor=s["actor"],tenant=s["tenant"],role=s["role"],verified=True,fresh=True,online=True)
        def source_for(s):
            source=progress_source(s["tenant"],s["actor"])
            if (not exact(source,["tenant","owner","revision","verified","fresh","fields"]) or source["tenant"]!=s["tenant"] or source["owner"]!=s["actor"]
                or not ident(source["revision"]) or source["verified"] is not True or source["fresh"] is not True or not fields_valid(source["fields"],full=True)):raise Hold("summary_source_review")
            return source
        def selection_ok(v):
            return isinstance(v,list) and 1<=len(v)<=len(METRICS) and all(isinstance(k,str) and k in METRICS for k in v) and len(set(v))==len(v)
        if ui_order is not None:
            @app.api_route("/v1/private/progress/recovery",methods=["GET","POST"])
            async def progress_recovery(req:Request):
                try:
                    write=req.method=="POST"
                    s=await run_in_threadpool(authenticate,req,write)
                    if not s or req.headers.getlist("x-bfit-ui-scope")!=[ui_scope(s)]:return deny(401)
                    if s["role"]!="client":return deny(404)
                    body,error=await parse_body(req,write)
                    if error:return deny(error)
                    op="read";intent=None
                    if write:
                        if not exact(body,["operation","intent"]) or body["operation"] not in ("reserve","verify","abandon") or not ident(body["intent"]):return deny(400)
                        op=body["operation"];intent=body["intent"]
                    if await run_in_threadpool(authenticate,req,write)!=s:return deny(401)
                    try:result=await run_in_threadpool(recovery_operation,s["tenant"],s["actor"],identity(s),op,intent,fictional=True,session_guard=mutation_guard(req,s))
                    except PermissionError:return deny(401)
                    except Hold:return reply(409,{"error":"Recovery needs review"})
                    if await run_in_threadpool(authenticate,req,write)!=s:return deny(401)
                    return reply(200,result)
                except Exception:return reply(503,{"error":"Recovery outcome needs review"})
        @app.get("/v1/private/progress")
        async def progress_read(req:Request):
            try:
                if req.url.query:return deny(400)
                s=await run_in_threadpool(authenticate,req,False)
                if not s:return deny(401)
                if s["role"]!="client":return deny(404)
                _,error=await parse_body(req,False)
                if error:return deny(error)
                result=await run_in_threadpool(read_summary,s["tenant"],s["actor"],identity(s),fictional=True)
                if await run_in_threadpool(authenticate,req,False)!=s:return deny(401)
                return reply(200,result)
            except Exception:return deny(404)
        @app.post("/v1/private/progress/receipt")
        async def progress_receipt(req:Request):
            try:
                s=await run_in_threadpool(authenticate,req,True)
                if not s:return deny(401)
                if s["role"]!="client":return deny(404)
                body,error=await parse_body(req,True)
                if error:return deny(error)
                if not exact(body,["intent"]) or not ident(body["intent"]):return deny(400)
                result=await run_in_threadpool(read_summary_receipt,s["tenant"],s["actor"],body["intent"],identity(s),fictional=True)
                if await run_in_threadpool(authenticate,req,True)!=s:return deny(401)
                return reply(200,result)
            except Exception:return deny(404)
        @app.post("/v1/private/progress/preview")
        async def progress_preview(req:Request):
            try:
                s=await run_in_threadpool(authenticate,req,True)
                if not s:return deny(401)
                if s["role"]!="client":return deny(404)
                body,error=await parse_body(req,True)
                if error:return deny(error)
                if not exact(body,["selected"]) or not selection_ok(body["selected"]):return deny(400)
                source=await run_in_threadpool(source_for,s)
                current=await run_in_threadpool(read_summary,s["tenant"],s["actor"],identity(s),fictional=True)
                if await run_in_threadpool(authenticate,req,True)!=s:return deny(401)
                return reply(200,dict(status="fictional-preview",sourceRevision=source["revision"],expected=current.get("revision",0),fields={k:source["fields"][k] for k in body["selected"]},recipient="self-only",consent=False,saved=False))
            except Exception:return deny(404)
        @app.post("/v1/private/progress")
        async def progress_save(req:Request):
            try:
                s=await run_in_threadpool(authenticate,req,True)
                if not s:return deny(401)
                if s["role"]!="client":return deny(404)
                if ui_order is not None and req.headers.getlist("x-bfit-ui-scope")!=[ui_scope(s)]:return deny(401)
                body,error=await parse_body(req,True)
                if error:return deny(error)
                if (not exact(body,["expected","intent","sourceRevision","selected","confirmation"]) or not ident(body["intent"]) or not ident(body["sourceRevision"])
                    or type(body["expected"]) is not int or not 0<=body["expected"]<10000 or not selection_ok(body["selected"])):return deny(400)
                c=body["confirmation"]
                if not exact(c,["fields","consent","recipient"]) or c["consent"] is not True or c["recipient"]!="self-only" or not fields_valid(c["fields"]):return deny(400)
                source=await run_in_threadpool(source_for,s)
                if await run_in_threadpool(authenticate,req,True)!=s:return deny(401)
                proposal=dict(body,tenant=s["tenant"],owner=s["actor"],confirmation=dict(c,tenant=s["tenant"],owner=s["actor"],sourceRevision=body["sourceRevision"],expected=body["expected"]))
                try:result=await run_in_threadpool(record_summary,proposal,identity(s),source,fictional=True,require_reservation=ui_order is not None,session_guard=mutation_guard(req,s))
                except PermissionError:return deny(401)
                except Hold:return reply(409,{"error":"Summary needs review","saved":False})
                # An unknown response after commit is NOT proof of abort. Original intent can be reconciled only under renewed authority.
                if await run_in_threadpool(authenticate,req,True)!=s:return deny(401)
                return reply(200,result)
            except Exception:return reply(503,{"error":"Summary outcome needs review","saved":None})
    if training_sync_review is not None and (training_sync_enabled is not True or not callable(training_sync_review)):raise RuntimeError("Explicit synthetic sync review required")
    if training_sync_ui is True:
        from .account_ui import account_asset
        @app.get("/account-fixture/")
        async def account_page(req:Request):
            s=await run_in_threadpool(authenticate,req,False)
            if not s:return deny(401)
            if s["role"]!="client":return deny(404)
            return Response(account_asset("index.html"),media_type="text/html")
        @app.get("/account-fixture/{asset}")
        async def account_module(asset:str,req:Request):
            s=await run_in_threadpool(authenticate,req,False)
            if not s:return deny(401)
            if s["role"]!="client" or asset not in ("account.css","account.mjs","account-sync-transport.fixture.mjs","training-sync-contract.mjs"):return deny(404)
            return Response(account_asset(asset),media_type="text/css" if asset.endswith(".css") else "text/javascript")
    if training_sync_enabled is True:
        from .training_sync_receipt import operate
        @app.get("/v1/private/training-sync/context")
        async def training_sync_context(req:Request):
            try:
                s=await run_in_threadpool(authenticate,req,False)
                if not s:return deny(401)
                if s["role"]!="client" or not token(s.get("csrf")):return deny(404)
                _,error=await parse_body(req,False)
                if error:return deny(error)
                if await run_in_threadpool(authenticate,req,False)!=s:return deny(401)
                return reply(200,{"subject":s["actor"],"csrf":s["csrf"],"scope":ui_scope(s),"snapshotAvailable":training_sync_review is not None})
            except Exception:return deny(404)
        @app.post("/v1/private/training-sync/receipt")
        async def training_sync_receipt(req:Request):
            try:
                s=await run_in_threadpool(authenticate,req,True)
                if not s:return deny(401)
                if s["role"]!="client":return deny(404)
                body,error=await parse_body(req,True)
                if error:return deny(error)
                if not exact(body,["operation","intent","baseDigest","localDigest","remoteDigest"]) or body["operation"] not in ("reserve","readback","abandon") or not ident(body["intent"]) or not all(token(body[k]) for k in ("baseDigest","localDigest","remoteDigest")):return deny(400)
                if await run_in_threadpool(authenticate,req,True)!=s:return deny(401)
                i=dict(actor=s["actor"],tenant=s["tenant"],role=s["role"],verified=True,fresh=True,online=True)
                binding={k:v for k,v in body.items() if k!="operation"}
                binding["subject"]=s["actor"]
                try:result=await run_in_threadpool(operate,s["tenant"],s["actor"],i,binding,body["operation"],fictional=True,session_guard=mutation_guard(req,s))
                except PermissionError:return deny(401)
                except Hold:return reply(409,{"error":"Synchronization receipt needs review"})
                if await run_in_threadpool(authenticate,req,True)!=s:return deny(401)
                return reply(200,result)
            except Exception:return reply(503,{"error":"Synchronization reservation outcome unknown"})
    if training_sync_enabled is True:
        from .training_sync_control import control,export_latest,export_training_history
        @app.api_route("/v1/private/training-sync/control",methods=["GET","POST"])
        async def training_sync_control(req:Request):
            try:
                write=req.method=="POST"
                s=await run_in_threadpool(authenticate,req,write)
                if not s:return deny(401)
                if s["role"]!="client":return deny(404)
                body,error=await parse_body(req,write)
                if error:return deny(error)
                op="read";expected=None
                if write:
                    if not isinstance(body,dict) or body.get("confirmed") is not True:return deny(400)
                    op=body.get("operation")
                    if op=="resume":
                        if not exact(body,["operation","confirmed","expected"]) or type(body["expected"]) is not int or body["expected"]<1:return deny(400)
                        expected=body["expected"]
                    elif not exact(body,["operation","confirmed"]) or op not in ("pause","request-deletion"):return deny(400)
                i=dict(actor=s["actor"],tenant=s["tenant"],role=s["role"],verified=True,fresh=True,online=True)
                if await run_in_threadpool(authenticate,req,write)!=s:return deny(401)
                result=await run_in_threadpool(control,s["tenant"],s["actor"],i,op,expected=expected,fictional=True,session_guard=mutation_guard(req,s))
                if await run_in_threadpool(authenticate,req,write)!=s:return deny(401)
                return reply(200,result)
            except PermissionError:return deny(401)
            except Hold:return reply(409,{"error":"Account control needs fresh review"})
            except Exception:return reply(503,{"error":"Account control outcome needs review"})
        @app.post("/v1/private/training-sync/export")
        async def training_sync_export(req:Request):
            try:
                s=await run_in_threadpool(authenticate,req,True)
                if not s:return deny(401)
                if s["role"]!="client":return deny(404)
                body,error=await parse_body(req,True)
                if error:return deny(error)
                if not isinstance(body,dict) or body.get("confirmed") is not True or not (exact(body,["confirmed"]) or exact(body,["confirmed","scope"]) and body["scope"]=="history"):return deny(400)
                i=dict(actor=s["actor"],tenant=s["tenant"],role=s["role"],verified=True,fresh=True,online=True)
                result=await run_in_threadpool(export_training_history if body.get("scope")=="history" else export_latest,s["tenant"],s["actor"],i,fictional=True)
                if await run_in_threadpool(authenticate,req,True)!=s:return deny(401)
                return reply(200,result)
            except Exception:return deny(404)
    if training_sync_review is not None:
        from .training_sync_snapshot import commit_reviewed,read_snapshot
        @app.api_route("/v1/private/training-sync/snapshot",methods=["GET","POST"])
        async def training_sync_snapshot(req:Request):
            try:
                write=req.method=="POST"
                s=await run_in_threadpool(authenticate,req,write)
                if not s:return deny(401)
                if s["role"]!="client":return deny(404)
                body,error=await parse_body(req,write,limit=256*1024 if write else MAX_BODY)
                if error:return deny(error)
                i=dict(actor=s["actor"],tenant=s["tenant"],role=s["role"],verified=True,fresh=True,online=True)
                if write:
                    if not exact(body,["intent","expected","rows","consent"]) or body["consent"] is not True or not ident(body["intent"]) or type(body["expected"]) is not int or not 0<=body["expected"]<1000000:return deny(400)
                    if await run_in_threadpool(authenticate,req,True)!=s:return deny(401)
                    try:result=await run_in_threadpool(commit_reviewed,s["tenant"],s["actor"],i,intent=body["intent"],expected=body["expected"],rows=body["rows"],review=training_sync_review,fictional=True,session_guard=mutation_guard(req,s))
                    except PermissionError:return deny(401)
                    except Hold:return reply(409,{"error":"Synchronization needs review"})
                else:
                    result=await run_in_threadpool(read_snapshot,s["tenant"],s["actor"],i,fictional=True)
                if await run_in_threadpool(authenticate,req,write)!=s:return deny(401)
                return reply(200,result)
            except Exception:return reply(503,{"error":"Synchronization outcome needs review"})
    if revoke_session is not None:
        if not callable(revoke_session):raise RuntimeError("Synthetic revocation authority required")
        @app.post("/v1/private/logout")
        async def logout(req:Request):
            try:
                cookies=req.headers.getlist("cookie");origins=req.headers.getlist("origin");csrf=req.headers.getlist("x-bfit-csrf")
                if len(cookies)!=1 or origins!=[fixture_origin] or len(csrf)!=1 or not token(csrf[0]) or req.url.scheme!="https" or req.url.query:return deny(401)
                values=[v for k,sep,v in (p.strip().partition("=") for p in cookies[0].split(";")) if k==COOKIE and sep]
                if len(values)!=1 or not token(values[0]):return deny(401)
                async for chunk in req.stream():
                    if chunk:return deny(400)
                if not await run_in_threadpool(revoke_session,values[0],csrf[0]):return deny(401)
                r=reply(200,{"status":"fictional-session-revoked"})
                r.delete_cookie(COOKIE,path="/",secure=True,httponly=True,samesite="strict")
                return r
            except Exception:return deny(401)
    @app.api_route("/v1/private/{route}/{object_id}",methods=["GET","POST"])
    async def handle(route:str,object_id:str,req:Request):
        try:
            if route not in ROUTES or req.method!=ROUTES[route] or not ident(object_id) or req.url.query:return deny(400)
            write=req.method=="POST"
            s=await run_in_threadpool(authenticate,req,write)
            if s is None:return deny(401)
            body,error=await parse_body(req,write)
            if error:return deny(error)
            if write and (not exact(body,["revision","confirmation","intent"]) or body["confirmation"] is not True or not ident(body["intent"]) or not ident(body["revision"])):return deny(400)
            o=await run_in_threadpool(resource,object_id)
            if (not isinstance(o,dict) or o.get("id")!=object_id or o.get("tenant")!=s["tenant"] or not ident(o.get("owner"))
                or not ident(o.get("revision")) or o.get("kind")!=route or o.get("publicOrigin") is not False or o.get("privateCache") is not False):return deny(404)
            e=await run_in_threadpool(evidence,s["actor"],s["tenant"],object_id,o["revision"],route)
            if not isinstance(e,dict) or e.get("verified") is not True or e.get("fresh") is not True or any(e.get(k)!=v for k,v in (("actor",s["actor"]),("tenant",s["tenant"]),("object",object_id),("owner",o["owner"]),("revision",o["revision"]))):return deny(404)
            if await run_in_threadpool(authenticate,req,write)!=s:return deny(401)
            client=s["role"]=="client" and s["actor"]==o["owner"]
            coach=s["role"]=="coach" and isinstance(e.get("assignedClients"),list) and o["owner"] in e["assignedClients"]
            if not write:
                if not client or route=="plan" and e.get("contentRight")!="verified":return deny(404)
                p=o.get("projection")
                if not exact(p,["recordCount","revision"]) or p["revision"]!=o["revision"] or type(p["recordCount"]) is not int or p["recordCount"]<0:return deny(404)
                return reply(200,{"recordCount":p["recordCount"],"revision":p["revision"]})
            if body["revision"]!=o["revision"] or body["intent"]!=e.get("intent"):return deny(404)
            if e.get("service")!="active" or any(e.get(k) is not True for k in ("termsMatched","paymentVerified")):return deny(404)
            if route=="check-in":
                if not client or any(e.get(k) is not True for k in ("consent","recipientMatched","selectionReviewed")):return deny(404)
            else:
                if not coach or any(e.get(k) is not True for k in ("evidenceMatched","safetyClear","humanApproved")):return deny(404)
                if route=="delivery" and (e.get("deliveryState")!="not-sent" or any(e.get(k) is not True for k in ("recipientMatched","claimVerified"))):return deny(404)
            admission=None
            if record_intents is True:
                # Only independently supplied, exact synthetic evidence metadata. Not a delivery or domain write.
                if not token(e.get("evidenceDigest")):return deny(404)
                row=dict(tenant=s["tenant"],intent=body["intent"],actor=s["actor"],object_id=object_id,revision=o["revision"],action=route,evidence_digest=e["evidenceDigest"])
                try:admission=await run_in_threadpool(record_admission,row,fictional=True,session_guard=mutation_guard(req,s))
                except PermissionError:return deny(401)
                except Hold:return reply(409,{"error":"Admission evidence needs review","committed":False,"sent":False})
            if await run_in_threadpool(authenticate,req,write)!=s:return deny(401)
            response={"status":"fictional-intent-admitted","revision":o["revision"],"committed":False,"sent":False}
            if admission is not None:response["admission"]=admission
            return reply(200,response)
        except Exception:return deny(404)
    return app
