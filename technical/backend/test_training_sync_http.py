import os,unittest
from concurrent.futures import ThreadPoolExecutor
from fastapi.testclient import TestClient
from .private_http import create_private_app,COOKIE,ORIGIN
from .store import connect,migrate
@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN"),"isolated PostgreSQL required")
class SyncReceiptHTTPTests(unittest.TestCase):
    def test_authenticated_receipt(self):
        with connect() as db:migrate(db)
        now=1000000
        session=dict(actor="fixture-http-sync-owner",tenant="fixture-http-sync-tenant",role="client",revoked=False,verifiedAt=now,expires=now+10000,csrf="b"*64)
        foreign=dict(session,actor="fixture-http-sync-other")
        coach=dict(session,role="coach")
        sessions={"a"*64:session,"c"*64:foreign,"d"*64:coach}
        app=create_private_app(session=sessions.get,resource=lambda _:None,evidence=lambda *_:None,clock=lambda:now,fictional=True,training_sync_enabled=True)
        path="/v1/private/training-sync/receipt"
        headers={"Cookie":COOKIE+"="+"a"*64,"Origin":ORIGIN,"X-BFit-CSRF":"b"*64}
        body=dict(operation="reserve",intent="fixture-http-sync-intent",baseDigest="a"*64,localDigest="b"*64,remoteDigest="c"*64)
        def call(b=body,h=headers):
            with TestClient(app,base_url=ORIGIN) as c:return c.post(path,json=b,headers=h)
        self.assertEqual(call(h={}).status_code,401)
        self.assertEqual(call(h={k:v for k,v in headers.items() if k!="X-BFit-CSRF"}).status_code,401)
        self.assertEqual(call(dict(body,subject="fixture-other")).status_code,400)
        self.assertEqual(call(dict(body,operation="commit")).status_code,400)
        self.assertEqual(call(dict(body,operation="readback")).json()["status"],"receipt-unknown")
        with ThreadPoolExecutor(max_workers=2) as pool:out=list(pool.map(lambda _:call(),range(2)))
        self.assertEqual(sorted(r.json()["status"] for r in out),["open-unconfirmed","reserved"])
        self.assertTrue(all(r.headers["cache-control"]=="no-store, private" and not r.json()["uploadAuthorized"] for r in out))
        self.assertEqual(call(dict(body,localDigest="d"*64)).status_code,409)
        self.assertEqual(call(dict(body,operation="readback"),dict(headers,Cookie=COOKIE+"="+"c"*64)).json()["status"],"receipt-unknown")
        self.assertEqual(call(h=dict(headers,Cookie=COOKIE+"="+"d"*64)).status_code,404)
        self.assertEqual(call(dict(body,operation="abandon")).json()["status"],"abandoned")
        self.assertEqual(call().json()["status"],"already-abandoned")
        session["revoked"]=True
        self.assertEqual(call().status_code,401)
        with connect() as db:self.assertEqual(db.execute("SELECT count(*) AS n FROM bfit_synthetic.app_training_sync_receipt WHERE tenant=%s",(session["tenant"],)).fetchone()["n"],1)
