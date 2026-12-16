"""Compare actual FastAPI policy decisions against JS authorization reference."""
import json,subprocess,tempfile,unittest
from pathlib import Path
from fastapi.testclient import TestClient
from .private_http import create_private_app,COOKIE,ORIGIN
class PolicyParityTests(unittest.TestCase):
    def test_shared_policy_vectors(self):
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/"vectors.json"
            subprocess.run(["node","technical/backend/private_policy_vectors.mjs",str(path)],check=True)
            cases=json.loads(path.read_text())
        self.assertEqual(len(cases),240)
        for c in cases:
            with self.subTest(case=c["name"]):
                r,a=c["request"],c["authority"];route=c["route"]
                session=dict(actor=a["actor"],tenant=a["tenant"],role=a["role"],revoked=False,verifiedAt=1000000,expires=1060000,csrf="b"*64)
                obj=dict(id="fixture-object",tenant=r["tenant"],owner=r["owner"],revision="fixture-rev",kind=route,publicOrigin=r["publicOrigin"],privateCache=r["privateCache"],projection=dict(recordCount=2,revision="fixture-rev"))
                evidence=dict(a,object=obj["id"],owner=obj["owner"],revision=obj["revision"],intent="fixture-intent")
                for k in ("consent","recipientMatched","selectionReviewed","evidenceMatched","safetyClear","humanApproved","deliveryState","claimVerified"):evidence[k]=r[k]
                app=create_private_app(session=lambda _:session,resource=lambda _:obj,evidence=lambda *_:evidence,clock=lambda:1000000,fictional=True)
                headers={"Cookie":COOKIE+"="+"a"*64}
                with TestClient(app,base_url=ORIGIN) as client:
                    path="/v1/private/"+route+"/"+obj["id"]
                    if route in ("own-log","own-export","plan"):response=client.get(path,headers=headers)
                    else:response=client.post(path,headers=headers|{"Origin":ORIGIN,"X-BFit-CSRF":"b"*64,"Content-Type":"application/json"},content=json.dumps(dict(revision=obj["revision"],confirmation=True,intent=evidence["intent"])))
                    self.assertEqual(response.status_code==200,c["allow"])
                    self.assertEqual(response.headers["cache-control"],"no-store, private")
if __name__=="__main__":unittest.main()
