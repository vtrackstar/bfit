"""Bounded Supabase sandbox transport; no provisioning, credential storage or live login.
Use the official PKCE client flow for obtaining credentials. This adapter only verifies
an already acquired token and independently checks provider user and local account state.
"""
import json,re,threading
from urllib.parse import urlsplit
import httpx
from .provider_signature_candidate import verifier,unique
from .provider_identity_candidate import resolve_provider_identity

class ProviderGatewayCandidate:
    def __init__(self,*,config,publishable_key,transport,clock,account_lookup,fictional=False):
        if fictional is not True or not callable(clock) or not callable(account_lookup) or not isinstance(transport,httpx.MockTransport):raise ValueError("Isolated provider rehearsal only")
        if not isinstance(config,dict) or set(config)!={"issuer","audience","algorithm","maxAgeSeconds","environment"} or config["environment"]!="provider-sandbox":raise ValueError("Sandbox configuration required")
        issuer=config["issuer"]
        if not isinstance(issuer,str) or not re.fullmatch(r"https://[a-z0-9-]+\.supabase\.co/auth/v1",issuer):raise ValueError("Pinned issuer required")
        if not isinstance(publishable_key,str) or not re.fullmatch(r"sb_publishable_[A-Za-z0-9_-]{8,200}",publishable_key):raise ValueError("Publishable key required")
        self._config=dict(config);self._key=publishable_key;self._clock=clock;self._lookup=account_lookup
        self._http=httpx.Client(transport=transport,follow_redirects=False,trust_env=False,timeout=5)
        self._lock=threading.Lock();self._cached=None;self._until=0
    def close(self):self._http.close()
    def _get(self,suffix,headers,limit):
        with self._http.stream("GET",self._config["issuer"]+suffix,headers=headers) as r:
            if r.status_code!=200 or "application/json" not in r.headers.get("content-type","").lower():raise ValueError("Provider unavailable")
            body=bytearray()
            for part in r.iter_bytes():
                body.extend(part)
                if len(body)>limit:raise ValueError("Provider response too large")
            return json.loads(body,object_pairs_hook=unique)
    def invalidate_keys(self):
        with self._lock:self._cached=None;self._until=0
    def _keys(self):
        with self._lock:
            now=self._clock()
            if self._cached is not None and now<self._until:return self._cached
            self._cached=None;self._until=0
            raw=self._get("/.well-known/jwks.json",{"Accept":"application/json"},65536)
            self._cached=verifier(raw,trusted_issuer=self._config["issuer"],fictional=True);self._until=now+60
            return self._cached
    def resolve(self,token):
        try:
            verified=resolve_provider_identity(token,self._config,self._keys(),self._lookup,self._clock(),fictional=True)
            if not verified:return None
            # No token in URL, query, output or application logs.
            user=self._get("/user",{"Accept":"application/json","apikey":self._key,"Authorization":"Bearer "+token},65536)
            if not isinstance(user,dict) or user.get("id")!=verified["subject"] or user.get("role")!="authenticated":return None
            # Recheck local authorization after provider network call; do not claim
            # that /user alone proves immediate provider-session revocation.
            current=self._lookup(verified["subject"])
            if not current or current.get("epoch")!=verified["epoch"] or current.get("enabled") is not True or current.get("role")!="client" or current.get("lifecycle") not in ("active","paused") or self._clock()>=verified["expires"]:return None
            return verified
        except Exception:return None
