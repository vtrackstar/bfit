"""Synthetic provider boundary and volatile session registry. No real login or provider integration."""
import hashlib,re,secrets,threading
from .private_http import ident,token,equal,COOKIE
from fastapi.responses import JSONResponse

FRESH_MS=300000
LIFETIME_MS=900000
MAX_SESSIONS=1000
ISSUER="fixture-issuer"
AUDIENCE="fixture-private-app"
def digest(v):return hashlib.sha256(v.encode()).hexdigest()

class FixtureSessions:
    def __init__(self,*,proof_resolver,account_resolver,clock,fictional=False):
        if fictional is not True or not all(callable(x) for x in (proof_resolver,account_resolver,clock)):raise RuntimeError("Synthetic authority required")
        self._proof=proof_resolver;self._account=account_resolver;self._clock=clock
        self._sessions={};self._used={};self._lock=threading.RLock()
    def _current(self,tenant,actor):
        a=self._account(tenant,actor)
        if (not isinstance(a,dict) or set(a)!={"tenant","actor","role","enabled","epoch"} or a["tenant"]!=tenant or a["actor"]!=actor
            or a["enabled"] is not True or a["role"] not in ("client","coach") or type(a["epoch"]) is not int or a["epoch"]<0):return None
        return a
    def _lookup(self,key,now):
        if not token(key):return None
        d=digest(key);s=self._sessions.get(d)
        if not s:return None
        a=self._current(s["tenant"],s["actor"])
        if not a or a["epoch"]!=s["epoch"] or a["role"]!=s["role"] or now>=s["expires"] or not 0<=now-s["verifiedAt"]<=FRESH_MS:
            self._sessions.pop(d,None);return None
        return s
    def _verified_proof(self,proof_handle,now):
        if type(now) is not int or not token(proof_handle):raise ValueError("Proof unavailable")
        p=self._proof(proof_handle)
        if (not isinstance(p,dict) or set(p)!={"issuer","audience","subject","tenant","proofId","verified","verifiedAt","expires","epoch"}
            or p["issuer"]!=ISSUER or p["audience"]!=AUDIENCE or p["verified"] is not True or not ident(p["subject"]) or not ident(p["tenant"]) or not ident(p["proofId"])
            or type(p["verifiedAt"]) is not int or type(p["expires"]) is not int or type(p["epoch"]) is not int
            or not 0<=now-p["verifiedAt"]<=FRESH_MS or now>=p["expires"]):raise ValueError("Proof unavailable")
        a=self._current(p["tenant"],p["subject"])
        if not a or a["epoch"]!=p["epoch"]:raise ValueError("Account unavailable")
        return p,a
    def issue(self,proof_handle,*,replace=None):
        # Only a server-injected verified proof resolver may establish identity.
        with self._lock:
            now=self._clock()
            p,a=self._verified_proof(proof_handle,now)
            # Retain proof replay protection until proof expiry, including after logout.
            self._used={k:v for k,v in self._used.items() if v>now}
            self._sessions={k:v for k,v in self._sessions.items() if v["expires"]>now and 0<=now-v["verifiedAt"]<=FRESH_MS}
            proof_key=(p["issuer"],p["proofId"])
            if proof_key in self._used or len(self._used)>=MAX_SESSIONS or len(self._sessions)>=MAX_SESSIONS:raise ValueError("Proof unavailable")
            if replace is not None:
                old=self._lookup(replace,now)
                if not old or old["tenant"]!=a["tenant"] or old["actor"]!=a["actor"] or p["verifiedAt"]<old["verifiedAt"]:raise ValueError("Rotation unavailable")
            key=secrets.token_hex(32);csrf=secrets.token_hex(32)
            expires=min(now+LIFETIME_MS,p["expires"],p["verifiedAt"]+FRESH_MS+1)
            self._sessions[digest(key)]={"tenant":a["tenant"],"actor":a["actor"],"role":a["role"],"epoch":a["epoch"],"verifiedAt":p["verifiedAt"],"expires":expires,"csrf":csrf,"revoked":False}
            self._used[proof_key]=p["expires"]
            if replace is not None:self._sessions.pop(digest(replace),None)
            return {"token":key,"csrf":csrf,"expires":expires}
    def resolve(self,key):
        with self._lock:
            try:
                s=self._lookup(key,self._clock())
                return {k:v for k,v in s.items() if k!="epoch"} if s else None
            except Exception:return None
    def revoke(self,key,csrf):
        with self._lock:
            s=self._lookup(key,self._clock())
            if not s or not token(csrf) or not equal(csrf,s["csrf"]):return False
            self._sessions.pop(digest(key),None);return True
    def revoke_account(self,tenant,actor):
        # Internal authority operation, not an HTTP endpoint.
        with self._lock:
            keys=[k for k,s in self._sessions.items() if s["tenant"]==tenant and s["actor"]==actor]
            for k in keys:self._sessions.pop(k,None)
            return len(keys)
    def cookie_response(self,issued):
        # No session token in JSON or URLs. CSRF token is returned only in the private no-store body.
        response=JSONResponse({"environment":"synthetic","csrf":issued["csrf"],"production_enabled":False},headers={"Cache-Control":"no-store, private"})
        seconds=max(0,(issued["expires"]-self._clock())//1000)
        response.set_cookie(COOKIE,issued["token"],max_age=seconds,secure=True,httponly=True,samesite="strict",path="/")
        return response
