import json,subprocess,tempfile,unittest
from pathlib import Path
from fastapi.testclient import TestClient
from .private_http import create_private_app,COOKIE,ORIGIN
class PlanMetadataTests(unittest.TestCase):
    def test_plan_admission_parity(self):
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/"plans.json"
            subprocess.run(["node","technical/backend/private_plan_vectors.mjs",str(path)],check=True)
            cases=json.loads(path.read_text())
        self.assertGreaterEqual(len(cases),30)
        for c in cases:
            with self.subTest(case=c["name"]):
                e=c["evidence"];i=e["identity"]
                # Fresh identity is derived from the session, not the provider payload.
                s=dict(actor=i["actor"],tenant=i["tenant"],role=i["role"],revoked=False,verifiedAt=1000000 if i["fresh"] else 699999,expires=1060000,csrf="b"*64)
                app=create_private_app(session=lambda _:s,resource=lambda _:None,evidence=lambda *_:None,clock=lambda:1000000,fictional=True,plan_source=lambda *_:e)
                with TestClient(app,base_url=ORIGIN) as client:
                    path="/v1/private/plan-metadata/"+c["order"]
                    h={"Cookie":COOKIE+"="+"a"*64}
                    response=client.get(path,headers=h)
                    allowed=c["expected"]["status"]=="fictional-reference-eligible"
                    self.assertEqual(response.status_code==200,allowed)
                    self.assertEqual(response.headers["cache-control"],"no-store, private")
                    if allowed:
                        self.assertEqual({k:v for k,v in response.json().items() if k not in ("environment","production_enabled")},c["expected"])
                        self.assertNotIn("fixture-not-projected",response.text)
                        self.assertEqual(client.get(path+"?owner=fixture-other",headers=h).status_code,400)
                        self.assertEqual(client.get(path,headers={}).status_code,401)
if __name__=="__main__":unittest.main()
