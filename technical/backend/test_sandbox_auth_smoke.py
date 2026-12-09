import unittest,httpx
from .sandbox_auth_smoke import smoke
REF="abcdefghijklmnopqrst";KEY="sb_publishable_fixture_public_key_1234"
EMAIL="fictional@example.invalid";PASS="fixture-only-password";TOKEN="fixture.synthetic.access.token";REFRESH="fixture-refresh-token"
class SandboxAuthSmokeTests(unittest.TestCase):
    def run_flow(self,*,logout=204,refresh=400,user=True,redirect=False,key=KEY,confirmed=True):
        calls=[]
        def handle(req):
            calls.append((req.method,req.url.path,req.url.query.decode()))
            self.assertEqual(req.url.host,REF+".supabase.co")
            self.assertEqual(req.headers["apikey"],KEY)
            if req.url.path.endswith("/user"):
                if "authorization" not in req.headers:return httpx.Response(302,headers={"location":"https://elsewhere.invalid"}) if redirect else httpx.Response(401)
                self.assertEqual(req.headers["authorization"],"Bearer "+TOKEN)
                return httpx.Response(200,json={"id":"same" if user else "foreign","email_confirmed_at":"verified","is_anonymous":False})
            if req.url.path.endswith("/logout"):return httpx.Response(logout)
            if req.url.query==b"grant_type=password":return httpx.Response(200,json={"access_token":TOKEN,"refresh_token":REFRESH,"token_type":"bearer","user":{"id":"same"}})
            if req.url.query==b"grant_type=refresh_token":
                return httpx.Response(200,json={"access_token":"fixture.renewed.access.token"}) if refresh==200 else httpx.Response(refresh)
            raise AssertionError("unexpected request")
        with httpx.Client(transport=httpx.MockTransport(handle)) as client:
            out=smoke(client,REF,key,EMAIL,PASS,confirmed=confirmed)
        return out,calls
    def test_happy_path(self):
        out,calls=self.run_flow()
        self.assertTrue(all(out[k] for k in ("unauthenticatedRejected","passwordSignIn","verifiedUser","localLogout","refreshRejectedAfterLogout")))
        self.assertEqual(len(calls),5)
        self.assertNotIn(TOKEN,str(out));self.assertNotIn(EMAIL,str(out));self.assertFalse(out["uploadAuthorized"])
    def test_failed_logout_no_refresh(self):
        out,calls=self.run_flow(logout=503)
        self.assertFalse(out["localLogout"]);self.assertFalse(out["refreshRejectedAfterLogout"]);self.assertEqual(len(calls),4)
    def test_wrong_user_still_logout(self):
        out,calls=self.run_flow(user=False)
        self.assertFalse(out["verifiedUser"]);self.assertTrue(out["localLogout"])
    def test_unexpected_refresh_success(self):
        out,calls=self.run_flow(refresh=200)
        self.assertFalse(out["refreshRejectedAfterLogout"])
        self.assertTrue(out["unexpectedRefreshCleanup"])
        self.assertEqual(len(calls),6)
        self.assertEqual(calls[-1][1],"/auth/v1/logout")
    def test_redirect_and_keys(self):
        out,calls=self.run_flow(redirect=True);self.assertFalse(out["unauthenticatedRejected"]);self.assertEqual(len(calls),1)
        for kwargs in (dict(key="sb_secret_never_send"),dict(confirmed=False)):
            out,calls=self.run_flow(**kwargs);self.assertEqual(calls,[]);self.assertFalse(out["passwordSignIn"])
