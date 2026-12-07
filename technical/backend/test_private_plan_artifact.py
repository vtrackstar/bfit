import copy,hashlib,json,subprocess,tempfile,unittest
from pathlib import Path
from fastapi.testclient import TestClient
from .private_http import create_private_app,COOKIE,ORIGIN
from .private_plan_artifact import artifact_bytes,MAX_ARTIFACT

class PlanArtifactTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/"plans.json"
            subprocess.run(["node","technical/backend/private_plan_vectors.mjs",str(p)],check=True)
            cls.cases=json.loads(p.read_text())
    def setUp(self):
        self.e=copy.deepcopy(self.cases[0]["evidence"])
        self.reference=json.loads(self.e["rawReference"])
        self.data=artifact_bytes(self.reference,self.e["approval"]["snapshotHash"])
        self.manifest=dict(artifactHash=hashlib.sha256(self.data).hexdigest(),artifactBytes=len(self.data))
        self.e["approval"].update(self.manifest);self.e["delivery"].update(self.manifest)
        self.session=dict(actor="fixture-owner",tenant="fixture-tenant",role="client",revoked=False,verifiedAt=1000000,expires=1060000,csrf="b"*64)
        self.h={"Cookie":COOKIE+"="+"a"*64}
        self.calls=[]
        self.payload=dict(tenant="fixture-tenant",owner="fixture-owner",order="fixture-order",record="fixture-delivery",reference=self.reference,bytes=self.data)
        self.on_fetch=lambda:None
        self.path="/v1/private/plan-artifact/fixture-order"
        def artifact(*args):
            self.calls.append(args);self.on_fetch();return copy.deepcopy(self.payload)
        self.app=create_private_app(session=lambda _:self.session,resource=lambda _:None,evidence=lambda *_:None,clock=lambda:1000000,fictional=True,plan_source=lambda *_:copy.deepcopy(self.e),artifact_source=artifact)
    def get(self,path=None,headers=None):
        with TestClient(self.app,base_url=ORIGIN) as c:return c.get(path or self.path,headers=self.h if headers is None else headers)
    def denied(self,code=404):
        r=self.get();self.assertEqual(r.status_code,code)
        self.assertNotIn(self.data,r.content);self.assertNotIn("Content-Disposition",r.headers);self.assertEqual(r.headers["Cache-Control"],"no-store, private")
    def test_exact_download_and_headers(self):
        r=self.get()
        self.assertEqual(r.status_code,200)
        self.assertEqual(r.content,self.data)
        self.assertEqual(r.headers["X-BFit-Artifact-SHA256"],self.manifest["artifactHash"])
        self.assertEqual(r.headers["X-BFit-Environment"],"synthetic")
        self.assertEqual(r.headers["X-BFit-Release-Admission"],"false")
        self.assertEqual(r.headers["Content-Disposition"],'attachment; filename="bfit-fictional-delivery-proof.json"')
        self.assertEqual(r.headers["Content-Type"],"application/octet-stream")
        self.assertEqual(r.headers["Cache-Control"],"no-store, private")
        self.assertNotIn("etag",r.headers)
        self.assertEqual(self.calls,[("fixture-tenant","fixture-owner","fixture-order","fixture-delivery",self.reference)])
        self.assertEqual(self.get(headers={}).status_code,401)
        self.assertEqual(self.get(self.path+"?owner=fixture-other").status_code,400)
        for k,v in (("Range","bytes=0-5"),("If-None-Match","*"),("If-Modified-Since","Mon, 07 Dec 2026 10:00:00 GMT")):
            self.assertEqual(self.get(headers=self.h|{k:v}).status_code,400)
        self.assertEqual(len(self.calls),1)
    def test_payment_and_rights_denial(self):
        for section,patch in (("payment",{"refund":"full"}),("payment",{"refund":"partial"}),("payment",{"dispute":"open"}),("payment",{"status":"pending"}),("payment",{"fresh":False}),("order",{"accepted":False}),("approval",{"humanApproved":False}),("delivery",{"right":"unknown"}),("delivery",{"restricted":False}),("delivery",{"recipient":"fixture-other"}),("delivery",{"publicOrigin":True}),("delivery",{"privateCache":True}),("catalog",{"admitted":False})):
            with self.subTest(section=section,patch=patch):
                prior=copy.deepcopy(self.e[section]);self.e[section].update(patch);self.denied();self.e[section]=prior
        self.session["actor"]="fixture-other";self.denied()
        self.session["actor"]="fixture-owner";self.session["role"]="coach";self.denied()
        self.assertEqual(self.calls,[])
    def test_byte_and_scope_integrity(self):
        for k,v in (("owner","fixture-other"),("tenant","fixture-other"),("order","fixture-other"),("record","fixture-other"),("reference",dict(self.reference,revision="fixture-other")),("bytes",self.data[:-1]),("bytes",b"x"*len(self.data)),("bytes",b"x"*(MAX_ARTIFACT+1)),("bytes",self.data.decode())):
            with self.subTest(k=k):
                old=self.payload[k];self.payload[k]=v;self.denied();self.payload[k]=old
        for k,v in (("artifactHash","b"*64),("artifactBytes",True),("artifactBytes",MAX_ARTIFACT+1)):
            old=self.e["delivery"][k];self.e["delivery"][k]=v;self.denied();self.e["delivery"][k]=old
        # Even a matching checksum cannot admit arbitrary content.
        data=b"fictional arbitrary bytes"
        for section in ("approval","delivery"):self.e[section].update(artifactHash=hashlib.sha256(data).hexdigest(),artifactBytes=len(data))
        self.payload["bytes"]=data;self.denied()
    def test_rechecks_after_artifact_read(self):
        for section,patch in (("payment",{"refund":"full"}),("delivery",{"right":"unknown"}),("delivery",{"record":"fixture-replaced"}),("catalog",{"mappingRevision":"fixture-other"}),("approval",{"humanApproved":False})):
            with self.subTest(section=section,patch=patch):
                prior=copy.deepcopy(self.e[section]);self.on_fetch=lambda:self.e[section].update(patch);self.denied();self.e[section]=prior
        # A new, internally consistent order/quote is not the same authorization decision.
        def replace_quote():
            self.e["order"]["quote"]="fixture-new-quote"
            self.e["payment"]["quote"]="fixture-new-quote"
        self.on_fetch=replace_quote;self.denied()
        self.e["order"]["quote"]="fixture-quote";self.e["payment"]["quote"]="fixture-quote"
        self.on_fetch=lambda:self.session.update(revoked=True)
        self.denied(401)
if __name__=="__main__":unittest.main()
