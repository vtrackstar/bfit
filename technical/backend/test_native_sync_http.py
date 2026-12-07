"""Exercise actual native review through authenticated HTTP and PostgreSQL, isolated only."""
import json,os,unittest,hashlib
from pathlib import Path
from fastapi.testclient import TestClient
from .private_http import create_private_app,COOKIE,ORIGIN
from .native_sync_review import review_native_candidate
from .store import connect,migrate
def snapshot_hash(subject,revision,rows):
    raw=json.dumps(dict(subject=subject,revision=revision,quarantined=False,rows=sorted(rows)),ensure_ascii=False,separators=(",",":"))
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()
@unittest.skipUnless(os.environ.get("BFIT_NATIVE_SYNC_TEST")=="1","assembled native diagnostic required")
class NativeSyncHTTPTests(unittest.TestCase):
    def test_native_authority(self):
        with connect() as db:migrate(db)
        subject="fixture-native-http-owner";tenant="fixture-native-http-tenant";now=1000000
        session=dict(actor=subject,tenant=tenant,role="client",revoked=False,verifiedAt=now,expires=now+10000,csrf="b"*64)
        app=create_private_app(session=lambda k:session if k=="a"*64 else None,resource=lambda _:None,evidence=lambda *_:None,clock=lambda:now,fictional=True,training_sync_enabled=True,training_sync_review=review_native_candidate)
        headers={"Cookie":COOKIE+"="+"a"*64,"Origin":ORIGIN,"X-BFit-CSRF":"b"*64}
        rows=sorted(json.loads(Path("app-assembled/app/empty-records.json").read_text()))
        base=snapshot_hash(subject,0,[])
        def proposal(intent,candidate):
            return dict(operation="reserve",intent=intent,baseDigest=base,remoteDigest=base,localDigest=snapshot_hash(subject,1,candidate))
        with TestClient(app,base_url=ORIGIN) as c:
            path="/v1/private/training-sync"
            bad=[[rows[0][0],"{}"]];intent="fixture-native-http-invalid"
            self.assertEqual(c.post(path+"/receipt",headers=headers,json=proposal(intent,bad)).status_code,200)
            self.assertEqual(c.post(path+"/snapshot",headers=headers,json=dict(intent=intent,expected=0,rows=bad,consent=True)).status_code,409)
            self.assertEqual(c.get(path+"/snapshot",headers=headers).json()["status"],"no_snapshot")
            self.assertEqual(c.post(path+"/receipt",headers=headers,json=proposal(intent,bad)|{"operation":"abandon"}).json()["status"],"abandoned")
            intent="fixture-native-http-valid";binding=proposal(intent,rows)
            self.assertEqual(c.post(path+"/receipt",headers=headers,json=binding).status_code,200)
            request=dict(intent=intent,expected=0,rows=rows,consent=True)
            response=c.post(path+"/snapshot",headers=headers,json=request)
            self.assertEqual(response.status_code,200,response.text)
            self.assertEqual(response.json()["status"],"fictional_snapshot_committed")
            self.assertEqual(c.get(path+"/snapshot",headers=headers).json()["payload"],rows)
            self.assertEqual(c.post(path+"/snapshot",headers=headers,json=request).json()["status"],"replay_noop")
            self.assertEqual(c.post(path+"/receipt",headers=headers,json=binding|{"operation":"readback"}).json()["status"],"already-committed")
