"""Loopback/test-only HTTP admission adapter. No login issuer, live records, provider calls, or mutation."""
import json,re,secrets,time
from fastapi import FastAPI,Request
from fastapi.responses import JSONResponse
from fastapi.middleware.trustedhost import TrustedHostMiddleware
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

def create_private_app(*,session,resource,evidence,clock=lambda:int(time.time()*1000),fictional=False,record_intents=False,revoke_session=None):
    if fictional is not True or not all(callable(x) for x in (session,resource,evidence,clock)):
        raise RuntimeError("Explicit synthetic authorities required")
    app=FastAPI(title="BFit private fixture",docs_url=None,redoc_url=None,openapi_url=None,redirect_slashes=False)
    app.add_middleware(TrustedHostMiddleware,allowed_hosts=["testserver","localhost","127.0.0.1","[::1]"])
    @app.middleware("http")
    async def protection(request,call_next):
        response=await call_next(request)
        response.headers.update({"Cache-Control":"no-store, private","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; frame-ancestors 'none'; base-uri 'none'","Cross-Origin-Resource-Policy":"same-origin"})
        return response
    def reply(status,body):return JSONResponse({"environment":"synthetic","production_enabled":False,**body},status_code=status)
    def deny(status):return reply(status,{"error":{400:"Invalid request",401:"Session unavailable",404:"Resource unavailable",413:"Request too large"}.get(status,"Resource unavailable")})
    if revoke_session is not None:
        if not callable(revoke_session):raise RuntimeError("Synthetic revocation authority required")
        @app.post("/v1/private/logout")
        async def logout(req:Request):
            try:
                cookies=req.headers.getlist("cookie");origins=req.headers.getlist("origin");csrf=req.headers.getlist("x-bfit-csrf")
                if len(cookies)!=1 or origins!=[ORIGIN] or len(csrf)!=1 or not token(csrf[0]) or req.url.scheme!="https" or req.url.query:return deny(401)
                values=[v for k,sep,v in (p.strip().partition("=") for p in cookies[0].split(";")) if k==COOKIE and sep]
                if len(values)!=1 or not token(values[0]):return deny(401)
                async for chunk in req.stream():
                    if chunk:return deny(400)
                if not revoke_session(values[0],csrf[0]):return deny(401)
                r=reply(200,{"status":"fictional-session-revoked"})
                r.delete_cookie(COOKIE,path="/",secure=True,httponly=True,samesite="strict")
                return r
            except Exception:return deny(401)
    @app.api_route("/v1/private/{route}/{object_id}",methods=["GET","POST"])
    async def handle(route:str,object_id:str,req:Request):
        try:
            if route not in ROUTES or req.method!=ROUTES[route] or not ident(object_id) or req.url.query:return deny(400)
            # Only one cookie header and one exact fixture session cookie. Never accept URL/header bearer tokens.
            cookie_headers=req.headers.getlist("cookie")
            if len(cookie_headers)!=1:return deny(401)
            cookies=[p.strip().partition("=") for p in cookie_headers[0].split(";")]
            values=[v for k,sep,v in cookies if k==COOKIE and sep]
            if len(values)!=1 or not token(values[0]) or req.url.scheme!="https":return deny(401)
            s=session(values[0]);now=clock()
            if (not isinstance(s,dict) or type(now) is not int or s.get("revoked") is not False
                or type(s.get("expires")) is not int or type(s.get("verifiedAt")) is not int
                or now>=s["expires"] or not 0<=now-s["verifiedAt"]<=300000
                or not ident(s.get("actor")) or not ident(s.get("tenant")) or s.get("role") not in ("client","coach")):return deny(401)
            write=req.method=="POST"
            if write:
                origins=req.headers.getlist("origin");csrf=req.headers.getlist("x-bfit-csrf")
                if origins!=[ORIGIN] or len(csrf)!=1 or not token(csrf[0]) or not equal(csrf[0],s.get("csrf")):return deny(401)
                if req.headers.getlist("content-type")!=["application/json"]:return deny(400)
            # Enforce a streaming cap even when Content-Length is absent or incorrect.
            raw=bytearray()
            async for chunk in req.stream():
                if len(raw)+len(chunk)>MAX_BODY:return deny(413)
                raw.extend(chunk)
            if write:
                try:body=json.loads(raw.decode("utf-8"),object_pairs_hook=strict_object,parse_constant=lambda x:(_ for _ in ()).throw(ValueError("constant")))
                except (ValueError,UnicodeError,RecursionError):return deny(400)
                if not exact(body,["revision","confirmation","intent"]) or body["confirmation"] is not True or not ident(body["intent"]) or not ident(body["revision"]):return deny(400)
            elif raw:return deny(400)
            o=resource(object_id)
            if (not isinstance(o,dict) or o.get("id")!=object_id or o.get("tenant")!=s["tenant"] or not ident(o.get("owner"))
                or not ident(o.get("revision")) or o.get("kind")!=route or o.get("publicOrigin") is not False or o.get("privateCache") is not False):return deny(404)
            e=evidence(s["actor"],s["tenant"],object_id,o["revision"],route)
            if not isinstance(e,dict) or e.get("verified") is not True or e.get("fresh") is not True or any(e.get(k)!=v for k,v in (("actor",s["actor"]),("tenant",s["tenant"]),("object",object_id),("owner",o["owner"]),("revision",o["revision"]))):return deny(404)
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
                try:admission=record_admission(row,fictional=True)
                except Hold:return reply(409,{"error":"Admission evidence needs review","committed":False,"sent":False})
            response={"status":"fictional-intent-admitted","revision":o["revision"],"committed":False,"sent":False}
            if admission is not None:response["admission"]=admission
            return reply(200,response)
        except Exception:return deny(404)
    return app
