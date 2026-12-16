import unittest,json
from fastapi.testclient import TestClient
from .private_http import create_private_app,COOKIE,ORIGIN
class PrivateHTTPTests(unittest.TestCase):
    def setUp(self):
        self.now=1000000;self.key="a"*64;self.csrf="b"*64;self.owner="fixture-owner";self.tenant="fixture-tenant";self.rev="fixture-revision";self.obj="fixture-object"
        self.s=dict(actor=self.owner,tenant=self.tenant,role="client",revoked=False,expires=self.now+60000,verifiedAt=self.now,csrf=self.csrf)
        self.o=dict(id=self.obj,tenant=self.tenant,owner=self.owner,revision=self.rev,kind="own-log",publicOrigin=False,privateCache=False,projection=dict(recordCount=2,revision=self.rev),raw="private-raw-marker")
        self.e=dict(verified=True,fresh=True,actor=self.owner,tenant=self.tenant,object=self.obj,owner=self.owner,revision=self.rev,contentRight="verified",service="active",termsMatched=True,paymentVerified=True,intent="fixture-intent",consent=True,recipientMatched=True,selectionReviewed=True,assignedClients=[self.owner],humanApproved=True,evidenceMatched=True,safetyClear=True,deliveryState="not-sent",claimVerified=True)
        self.app=create_private_app(session=lambda k:self.s if k==self.key else None,resource=lambda k:self.o if k==self.obj else None,evidence=lambda *_:self.e,clock=lambda:self.now,fictional=True)
        self.c=TestClient(self.app,base_url=ORIGIN);self.addCleanup(self.c.close)
        self.h={"Cookie":COOKIE+"="+self.key};self.posth=self.h|{"Origin":ORIGIN,"X-BFit-CSRF":self.csrf,"Content-Type":"application/json"}
        self.body=dict(revision=self.rev,confirmation=True,intent="fixture-intent")
    def get(self,route="own-log",headers=None):return self.c.get("/v1/private/"+route+"/"+self.obj,headers=self.h if headers is None else headers)
    def post(self,route="check-in",headers=None,body=None):
        self.o["kind"]=route
        return self.c.post("/v1/private/"+route+"/"+self.obj,headers=self.posth if headers is None else headers,content=json.dumps(self.body if body is None else body))
    def test_minimal_and_session(self):
        r=self.get();self.assertEqual(r.status_code,200);self.assertEqual(r.json()["recordCount"],2);self.assertNotIn("private-raw-marker",r.text)
        self.assertEqual(r.headers["Cache-Control"],"no-store, private");self.assertNotIn("access-control-allow-origin",r.headers)
        for h in ({},{"Authorization":"Bearer "+self.key},{"Cookie":COOKIE+"=wrong"},{"Cookie":self.h["Cookie"]+"; "+self.h["Cookie"]}):
            self.assertEqual(self.get(headers=h).status_code,401)
        for patch in (dict(revoked=True),dict(expires=self.now),dict(verifiedAt=self.now-300001),dict(verifiedAt=self.now+1)):
            original=self.s.copy();self.s.update(patch);self.assertEqual(self.get().status_code,401);self.s=original
        self.assertEqual(self.c.get("/v1/private/own-log/"+self.obj+"?token="+self.key,headers=self.h).status_code,400)
        with TestClient(self.app,base_url="http://testserver") as c:self.assertEqual(c.get("/v1/private/own-log/"+self.obj,headers=self.h).status_code,401)
    def test_object_scope(self):
        for patch in (dict(tenant="fixture-other"),dict(owner="fixture-other"),dict(publicOrigin=True),dict(privateCache=True),dict(projection=dict(recordCount=2,revision=self.rev,raw="bad"))):
            original=self.o.copy();self.o.update(patch);self.assertEqual(self.get().status_code,404);self.o=original
        self.e.update(service="ended",paymentVerified=False)
        self.assertEqual(self.get().status_code,200)
        self.o["kind"]="own-export";self.assertEqual(self.get("own-export").status_code,200)
        self.o["kind"]="plan";self.e["contentRight"]="unknown";self.assertEqual(self.get("plan").status_code,404)
    def test_checkin(self):
        r=self.post();self.assertEqual(r.status_code,200);self.assertFalse(r.json()["committed"]);self.assertFalse(r.json()["sent"])
        for patch in (dict(Origin="https://other.invalid"),{"X-BFit-CSRF":"c"*64},{"Content-Type":"text/plain"}):
            self.assertNotEqual(self.post(headers=self.posth|patch).status_code,200)
        for patch in (dict(paid=True),dict(confirmation=False),dict(revision="fixture-other"),dict(intent="fixture-other")):
            self.assertNotEqual(self.post(body=self.body|patch).status_code,200)
        for k in ("consent","selectionReviewed","recipientMatched","paymentVerified","termsMatched","fresh"):
            self.e[k]=False;self.assertEqual(self.post().status_code,404);self.e[k]=True
        path="/v1/private/check-in/"+self.obj
        self.assertEqual(self.c.post(path,headers=self.posth,content='{"revision":"fixture-revision","confirmation":true,"intent":"fixture-intent","intent":"fixture-other"}').status_code,400)
        self.assertEqual(self.c.post(path,headers=self.posth,content=" "*2049).status_code,413)
    def test_coach_scope(self):
        self.s.update(actor="fixture-coach",role="coach");self.e["actor"]="fixture-coach"
        self.assertEqual(self.post("review").status_code,200)
        for k,v in (("assignedClients",[]),("humanApproved",False),("safetyClear",False),("evidenceMatched",False)):
            prev=self.e[k];self.e[k]=v;self.assertEqual(self.post("review").status_code,404);self.e[k]=prev
        self.assertEqual(self.post("delivery").status_code,200)
        self.e["deliveryState"]="uncertain";self.assertEqual(self.post("delivery").status_code,404)
        self.o["kind"]="own-log";self.assertEqual(self.get().status_code,404)
    def test_factory_refuses_unconfigured(self):
        with self.assertRaises(RuntimeError):create_private_app(session=None,resource=None,evidence=None)
if __name__=="__main__":unittest.main()
