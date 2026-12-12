import os,unittest
from concurrent.futures import ThreadPoolExecutor
from fastapi.testclient import TestClient
from .private_http import create_private_app,COOKIE,ORIGIN
from .store import connect,migrate
from .training_sync_snapshot import digest
@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN"),"isolated PostgreSQL required")
class TwoDeviceSyncTests(unittest.TestCase):
    def test_two_sessions_one_snapshot(self):
        with connect() as db:migrate(db)
        now=1000000
        owner=dict(actor="fixture-two-device-owner",tenant="fixture-two-device-tenant",role="client",revoked=False,verifiedAt=now,expires=now+10000,csrf="b"*64)
        sessions={"a"*64:dict(owner),"c"*64:dict(owner,csrf="d"*64),"e"*64:dict(owner,actor="fixture-two-device-other"),"f"*64:dict(owner,role="coach")}
        key="bfit-first-pushup-v1"
        # Explicit synthetic oracle accepts only exact preselected fictional records.
        # Not native programming validation, nor a client-supplied approval.
        allowed=[[[key,'{"history":[1]}']],[[key,'{"history":[1,2]}']]]
        def review(binding,prior,candidate):
            ok=any(candidate==r for r in allowed) and (not prior or prior==allowed[0] and candidate==allowed[1])
            return dict(binding=binding,verified=ok,observedHistoryPreserved=ok)
        app=create_private_app(session=sessions.get,resource=lambda _:None,evidence=lambda *_:None,clock=lambda:now,fictional=True,training_sync_enabled=True,training_sync_review=review)
        base="/v1/private/training-sync"
        def call(method,path,device="a",body=None):
            h={"Cookie":COOKIE+"="+device*64,"Origin":ORIGIN,"X-BFit-CSRF":sessions[device*64]["csrf"]}
            with TestClient(app,base_url=ORIGIN) as c:return c.request(method,base+path,headers=h,**({"json":body} if body is not None else {}))
        def reserve(intent):return dict(operation="reserve",intent=intent,baseDigest="a"*64,localDigest="b"*64,remoteDigest="c"*64)
        a="fixture-two-device-a";b="fixture-two-device-b"
        payload=dict(intent=a,expected=0,rows=allowed[0],consent=True)
        self.assertEqual(call("GET","/snapshot").json()["status"],"no_snapshot")
        self.assertEqual(call("POST","/snapshot",body=payload).status_code,409)
        self.assertEqual(call("POST","/receipt",body=reserve(a)).json()["status"],"reserved")
        self.assertEqual(call("POST","/snapshot",body=dict(payload,consent=False)).status_code,400)
        self.assertEqual(call("POST","/snapshot",body=dict(payload,owner="fixture-other")).status_code,400)
        self.assertEqual(call("POST","/snapshot",body=dict(payload,rows=[[key,'{"history":[9]}']])).status_code,409)
        with ThreadPoolExecutor(max_workers=2) as pool:out=list(pool.map(lambda d:call("POST","/snapshot",d,payload),["a","c"]))
        self.assertEqual(sorted(r.json()["status"] for r in out),["fictional_snapshot_committed","replay_noop"])
        restored=call("GET","/snapshot","c")
        self.assertEqual(restored.json()["payload"],allowed[0]);self.assertEqual(restored.json()["digest"],digest(allowed[0]))
        self.assertEqual(restored.headers["cache-control"],"no-store, private")
        self.assertEqual(call("POST","/receipt","c",dict(reserve(a),operation="readback")).json()["status"],"already-committed")
        self.assertEqual(call("GET","/snapshot","e").json()["status"],"no_snapshot")
        self.assertEqual(call("GET","/snapshot","f").status_code,404)
        self.assertEqual(call("POST","/receipt","c",reserve(b)).json()["status"],"reserved")
        updated=dict(intent=b,expected=1,rows=allowed[1],consent=True)
        self.assertEqual(call("POST","/snapshot","c",dict(updated,expected=0)).status_code,409)
        self.assertEqual(call("POST","/snapshot","c",updated).json()["revision"],2)
        self.assertEqual(call("GET","/snapshot","a").json()["payload"],allowed[1])
        self.assertEqual(call("POST","/snapshot","a",payload).json()["status"],"replay_noop")
        self.assertEqual(call("GET","/snapshot","a").json()["revision"],2)
        sessions["a"*64]["revoked"]=True
        self.assertEqual(call("GET","/snapshot","a").status_code,401)
        self.assertEqual(call("GET","/snapshot","c").json()["revision"],2)
