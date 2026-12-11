"""Private same-origin WSGI transport candidate; never exposed by default.

The qualified host must terminate TLS, enforce the same body limit and timeouts
before this adapter, and suppress cookies/body from logs. The opaque cookie
is minted by a separate trusted login flow; this route cannot issue one.
No CORS, account bootstrap, raw history export, or public deployment.
"""
import hashlib,json,re
from .customer_service_candidate import MAX_BODY
from .customer_control_executor import HOLD
from .customer_native_replay_review import digest

COOKIE="__Host-bfit-customer"
PATH="/bfit/api/customer-service"
ORIGIN="https://bfit-app.trainwithbfit.workers.dev"
HOST="bfit-app.trainwithbfit.workers.dev"
HEADERS=[("Content-Type","application/json; charset=utf-8"),("Cache-Control","private, no-store"),("Vary","Cookie"),("X-Content-Type-Options","nosniff"),("Referrer-Policy","no-referrer")]

def cookie_ref(raw):
    if not isinstance(raw,str) or len(raw)>8192:return None
    found=[]
    for part in raw.split(";"):
        key,sep,value=part.strip().partition("=")
        if key.strip()==COOKIE:
            if not sep or key!=COOKIE or not digest(value):return None
            found.append(value)
    if len(found)!=1:return None
    return hashlib.sha256(found[0].encode("ascii")).hexdigest()

def create_customer_http(*,enabled=False,service=None):
    if enabled is True and not callable(service):raise ValueError("private service required")
    def app(env,start):
        def reply(code,body=HOLD):
            data=json.dumps(body,separators=(",",":"),ensure_ascii=True,allow_nan=False).encode("ascii")
            start(code,HEADERS+[("Content-Length",str(len(data)))])
            return [data]
        if enabled is not True:return reply("503 Service Unavailable")
        try:
            if env.get("REQUEST_METHOD")!="POST":return reply("405 Method Not Allowed")
            if env.get("PATH_INFO")!=PATH or env.get("QUERY_STRING","")!="":return reply("400 Bad Request")
            if env.get("wsgi.url_scheme")!="https" or env.get("HTTP_HOST")!=HOST:return reply("400 Bad Request")
            if env.get("HTTP_ORIGIN")!=ORIGIN or env.get("HTTP_SEC_FETCH_SITE")!="same-origin":return reply("403 Forbidden")
            if any(env.get(k) for k in ("HTTP_AUTHORIZATION","HTTP_TRANSFER_ENCODING","HTTP_CONTENT_ENCODING","HTTP_X_HTTP_METHOD_OVERRIDE")):return reply("400 Bad Request")
            if env.get("CONTENT_TYPE")!="application/json":return reply("415 Unsupported Media Type")
            ref=cookie_ref(env.get("HTTP_COOKIE"))
            if ref is None:return reply("401 Unauthorized")
            length=env.get("CONTENT_LENGTH","")
            if not isinstance(length,str) or re.fullmatch(r"[1-9][0-9]{0,6}",length) is None:return reply("400 Bad Request")
            n=int(length)
            if n>MAX_BODY:return reply("413 Payload Too Large")
            data=env["wsgi.input"].read(n)
            if not isinstance(data,bytes) or len(data)!=n:return reply("400 Bad Request")
            result=service(ref,data.decode("utf-8","strict"))
            # Only known status envelopes leave the trusted service. A future
            # raw-history response requires a separate reviewed transport.
            if result==HOLD:return reply("409 Conflict")
            if not isinstance(result,dict) or result.get("releaseAdmission") is not False:return reply("409 Conflict")
            allowed={
              "account-ready":{"status","accountId","revision","consent","uploadAuthorized","releaseAdmission"},
              "account-state":{"status","lifecycle","identityRevision","consentRevision","epoch","enabled","uploadAuthorized","releaseAdmission"},
              "control-applied":{"status","lifecycle","identityRevision","consentRevision","epoch","enabled","uploadAuthorized","releaseAdmission"},
              "committed":{"status","revision","digest","releaseAdmission"},
              "replay-noop":{"status","revision","digest","releaseAdmission"},
              "receipt-verified":{"status","revision","digest","releaseAdmission"},
            }
            if set(result)!=allowed.get(result.get("status")):return reply("409 Conflict")
            if result.get("status")=="account-ready":
                from .customer_control_executor import consent,uid,uint
                if not uid(result["accountId"]) or not uint(result["revision"]) or not consent(result["consent"],"account-state") or result["uploadAuthorized"] is not False:return reply("409 Conflict")
            if result.get("status") in ("account-state","control-applied"):
                from .customer_control_executor import consent
                if not consent(result,result["status"]):return reply("409 Conflict")
            if result.get("status") in ("committed","replay-noop","receipt-verified"):
                from .customer_control_executor import uint
                if not uint(result["revision"]) or result["revision"]<1 or not digest(result["digest"]):return reply("409 Conflict")
            return reply("200 OK",result)
        except Exception:
            return reply("409 Conflict")
    return app
