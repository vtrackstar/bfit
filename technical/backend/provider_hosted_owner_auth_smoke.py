"""Owner-operated, sandbox-only authentication smoke. No account enrollment or training writes.
Run from a private interactive terminal, with two disposable verified test accounts.
Never run in CI or pass credentials as arguments, environment variables or files.
"""
import getpass
import json
import os
import re
import ssl
import sys
import time
import httpx
from .provider_hosted_auth_preflight import ISSUER,URL,MAX_BYTES
from .provider_signature_candidate import _public_key_verifier,unique
from .provider_identity_candidate import canonical_uuid

class Hold(Exception):pass

def require(condition):
    if not condition:raise Hold("authentication qualification held")

class Smoke:
    def __init__(self,client,key,clock=time.time):
        require(isinstance(key,str) and re.fullmatch(r"sb_publishable_[A-Za-z0-9_-]{8,200}",key))
        self.client,self.key,self.clock=client,key,clock
        self.sessions=[]
        self.verifier=None

    def request(self,method,suffix,*,body=None,token=None,allowed=(200,),parse=True):
        headers={"Accept":"application/json","apikey":self.key}
        if token is not None:
            require(isinstance(token,str) and 20<=len(token)<=8192 and re.fullmatch(r"[A-Za-z0-9_.-]+",token))
            headers["Authorization"]="Bearer "+token
        target=ISSUER+suffix
        with self.client.stream(method,target,headers=headers,json=body) as r:
            require(r.url==httpx.URL(target) and r.status_code in allowed)
            if not parse:return r.status_code
            require("application/json" in r.headers.get("content-type","").lower())
            data=bytearray()
            for chunk in r.iter_bytes():
                data.extend(chunk);require(len(data)<=MAX_BYTES)
            obj=json.loads(data,object_pairs_hook=unique,parse_constant=lambda _: (_ for _ in ()).throw(Hold("invalid JSON")))
            require(isinstance(obj,dict))
            return obj

    def keys(self):
        self.verifier=_public_key_verifier(self.request("GET","/.well-known/jwks.json"),trusted_issuer=ISSUER)

    def proof(self,token):
        p=self.verifier(token,issuer=ISSUER,audience="authenticated",algorithm="ES256")
        now=int(self.clock())
        require(p and p["verified"] is True and canonical_uuid(p["sub"]) and canonical_uuid(p["session_id"]))
        require(type(p["iat"]) is int and type(p["exp"]) is int and 0<=now-p["iat"]<=300 and now<p["exp"] and p["exp"]-p["iat"]<=3600)
        return p

    def user(self,token,expected):
        p=self.proof(token)
        u=self.request("GET","/user",token=token)
        require(u.get("id")==p["sub"]==expected and u.get("role")=="authenticated" and u.get("is_anonymous") is False and isinstance(u.get("email_confirmed_at"),str) and bool(u["email_confirmed_at"]))
        return p

    def login(self,email,password):
        require(isinstance(email,str) and "@" in email and 3<=len(email)<=254 and isinstance(password,str) and 1<=len(password)<=1024)
        s=self.request("POST","/token?grant_type=password",body={"email":email,"password":password})
        token=s.get("access_token");refresh=s.get("refresh_token")
        # Track a returned session before proof validation so failure still attempts cleanup.
        if isinstance(token,str):self.sessions.append(token)
        require(isinstance(refresh,str) and 1<=len(refresh)<=8192)
        p=self.proof(token)
        self.user(token,p["sub"])
        return token,refresh,p

    def logout(self,token):
        self.request("POST","/logout?scope=local",token=token,allowed=(204,200),parse=False)
        if token in self.sessions:self.sessions.remove(token)

    def revoke_test(self,first,second):
        token,refresh,p=first;other,_,q=second
        require(p["sub"]!=q["sub"] and p["session_id"]!=q["session_id"])
        try:self.user(token,q["sub"])
        except Hold:pass
        else:raise Hold("cross-owner verification unexpectedly accepted")
        self.logout(token)
        # The refresh credential must be rejected; access-token validity is
        # intentionally NOT interpreted as immediate session revocation.
        status=self.request("POST","/token?grant_type=refresh_token",body={"refresh_token":refresh},allowed=(400,401,403),parse=False)
        require(status in (400,401,403))
        self.user(other,q["sub"])
        return dict(twoDistinctVerifiedUsers=True,crossOwnerProofDenied=True,localSignoutAccepted=True,refreshRejected=True,otherUserUnaffected=True,immediateSessionRowRevocationVerified=False,trainingWrites=False,releaseAdmission=False)

    def cleanup(self):
        ok=True
        for token in list(self.sessions):
            try:self.logout(token)
            except Exception:ok=False
        return ok

def main():
    if os.environ.get("CI") or not sys.stdin.isatty() or not sys.stdout.isatty():
        print("Interactive private terminal required.");return 1
    if input("Type SANDBOX TEST to confirm two disposable verified accounts only: ")!="SANDBOX TEST":return 1
    result=None;clean=False
    try:
        tls=ssl.create_default_context();tls.minimum_version=ssl.TLSVersion.TLSv1_2
        with httpx.Client(verify=tls,trust_env=False,follow_redirects=False,timeout=8.0) as client:
            runner=Smoke(client,getpass.getpass("Sandbox publishable key (not secret/service key): ").strip())
            try:
                runner.keys()
                a=runner.login(input("Disposable test account A email: ").strip(),getpass.getpass("A password: "))
                b=runner.login(input("Disposable test account B email: ").strip(),getpass.getpass("B password: "))
                result=runner.revoke_test(a,b)
            finally:clean=runner.cleanup()
    except (Exception,KeyboardInterrupt):
        print("Qualification held. No credentials or provider response printed.")
    if result is None or not clean:
        print(json.dumps(dict(audit="hosted-owner-auth-smoke",status="hold",knownSessionsCleanupConfirmed=clean,releaseAdmission=False)));return 1
    print(json.dumps(dict(audit="hosted-owner-auth-smoke",status="passed",knownSessionsCleanupConfirmed=True,**result)));return 0

if __name__=="__main__":sys.exit(main())
