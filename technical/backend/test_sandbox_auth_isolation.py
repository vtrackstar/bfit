import base64,json,unittest,uuid
import httpx
from .sandbox_auth_isolation import smoke,SANDBOX_REF,ORIGIN,REQUIRED

KEY="sb_publishable_fictional_test_key_12345"
A=("a@example.invalid","fictional A password")
B=("b@example.invalid","fictional B password")
def b64(x):return base64.urlsafe_b64encode(json.dumps(x).encode()).decode().rstrip("=")
class Provider:
    def __init__(self,*,expose=False,cross=False,logout_failure=False,refresh_survives=False,redirect=False):
        self.expose=expose;self.cross=cross;self.logout_failure=logout_failure;self.refresh_survives=refresh_survives;self.redirect=redirect
        self.calls=[];self.active={};self.revoked=set();self.refresh={};self.identities={A[0]:str(uuid.UUID(int=1)),B[0]:str(uuid.UUID(int=2))}
    def __call__(self,req):
        assert str(req.url).startswith(ORIGIN+"/")
        assert req.headers["apikey"]==KEY
        path=req.url.path;self.calls.append((req.method,path,req.url.params.get("grant_type")))
        access=req.headers.get("Authorization","").removeprefix("Bearer ")
        def response(status,data=None):return httpx.Response(status,json=data) if data is not None else httpx.Response(status)
        if self.redirect:return response(302)
        if path=="/auth/v1/token" and req.url.params.get("grant_type")=="password":
            email=json.loads(req.content)["email"];subject=self.identities[A[0] if self.cross else email];sid=str(uuid.UUID(int=len(self.active)+len(self.revoked)+10))
            user={"id":subject,"email":email,"email_confirmed_at":"2026-12-08T00:00:00Z","is_anonymous":False}
            t="header."+b64({"sub":subject,"iss":ORIGIN+"/auth/v1","session_id":sid})+".signature"
            rt="fictional-refresh-"+sid;self.active[t]=user;self.refresh[rt]=t
            return response(200,{"access_token":t,"refresh_token":rt,"token_type":"bearer","user":user})
        if path=="/auth/v1/user":return response(200,self.active[access]) if access in self.active else response(401)
        if path=="/rest/v1/identity":return response(200,[]) if self.expose else response(406)
        if path=="/auth/v1/logout":
            if self.logout_failure and not self.revoked:return response(503)
            if access in self.active:self.active.pop(access);self.revoked.add(access);return response(204)
            return response(401)
        if path=="/auth/v1/token":
            if self.refresh_survives:
                t="fictional-unexpected-access-token";self.active[t]={"id":"unexpected"};return response(200,{"access_token":t})
            return response(400)
        return response(404)
class IsolationTests(unittest.TestCase):
    def run_case(self,p,**kw):
        with httpx.Client(transport=httpx.MockTransport(p)) as c:
            return smoke(c,kw.get("ref",SANDBOX_REF),kw.get("key",KEY),kw.get("credentials",[A,B]),confirmed=kw.get("confirmed",True))
    def test_success(self):
        p=Provider();v=self.run_case(p);self.assertTrue(all(v[k] for k in REQUIRED),v);self.assertFalse(p.active);self.assertFalse(v["accountAuthorityProven"])
        self.assertEqual(sum(x[1]=="/auth/v1/logout" for x in p.calls),3)
    def test_schema_empty_not_isolation(self):
        p=Provider(expose=True);v=self.run_case(p);self.assertFalse(v["privateSchemaDenied"]);self.assertTrue(v["cleanupConfirmed"]);self.assertFalse(p.active)
    def test_subject_mismatch(self):
        p=Provider(cross=True);v=self.run_case(p);self.assertFalse(v["differentSubject"]);self.assertTrue(v["cleanupConfirmed"]);self.assertFalse(p.active)
    def test_failed_logout_no_retry_or_refresh(self):
        p=Provider(logout_failure=True);v=self.run_case(p);self.assertFalse(v["localLogout"]);self.assertTrue(v["cleanupRequired"]);self.assertEqual(sum(x[1]=="/auth/v1/logout" for x in p.calls),3);self.assertFalse(any(x[2]=="refresh_token" for x in p.calls))
    def test_unexpected_refresh_cleanup(self):
        p=Provider(refresh_survives=True);v=self.run_case(p);self.assertFalse(v["revokedRefreshDenied"]);self.assertTrue(v["unexpectedRefreshCleanup"]);self.assertFalse(p.active)
    def test_refuse_wrong_environment_key_or_duplicate(self):
        for kwargs in ({"ref":"a"*20},{"key":"sb_secret_bad"},{"credentials":[A,A]},{"confirmed":False}):
            p=Provider();v=self.run_case(p,**kwargs);self.assertFalse(p.calls);self.assertFalse(v["productionEnabled"])
    def test_redirect_no_follow(self):
        p=Provider(redirect=True);v=self.run_case(p);self.assertEqual(len(p.calls),1);self.assertFalse(v["anonymousDenied"])
if __name__=="__main__":unittest.main()
