import os,unittest,json
from concurrent.futures import ThreadPoolExecutor
from fastapi.testclient import TestClient
from .private_http import create_private_app,COOKIE,ORIGIN
from .app_intent import record_admission
from .store import connect,migrate
import psycopg
@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN"),"dedicated PostgreSQL required")
class PrivateIntentTests(unittest.TestCase):
    def test_authorized_admission_and_replay(self):
        with connect() as db:migrate(db)
        key="a"*64;csrf="b"*64;now=1000000
        owner="fixture-http-owner";tenant="fixture-http-tenant";obj="fixture-http-object";rev="fixture-http-rev";intent="fixture-http-intent"
        s=dict(actor=owner,tenant=tenant,role="client",revoked=False,verifiedAt=now,expires=now+60000,csrf=csrf)
        o=dict(id=obj,tenant=tenant,owner=owner,revision=rev,kind="check-in",publicOrigin=False,privateCache=False)
        e=dict(actor=owner,tenant=tenant,object=obj,owner=owner,revision=rev,verified=True,fresh=True,service="active",termsMatched=True,paymentVerified=True,intent=intent,consent=True,recipientMatched=True,selectionReviewed=True,evidenceDigest="d"*64,raw="not-stored")
        h={"Cookie":COOKIE+"="+key,"Origin":ORIGIN,"X-BFit-CSRF":csrf,"Content-Type":"application/json"}
        body=dict(revision=rev,confirmation=True,intent=intent);path="/v1/private/check-in/"+obj
        app=create_private_app(session=lambda k:s if k==key else None,resource=lambda k:o if k==obj else None,evidence=lambda *_:e,clock=lambda:now,fictional=True,record_intents=True)
        def call(headers=h):
            with TestClient(app,base_url=ORIGIN) as c:return c.post(path,headers=headers,content=json.dumps(body))
        def count():
            with connect() as db:return db.execute("SELECT count(*) n FROM bfit_synthetic.app_intent_admission WHERE tenant=%s",(tenant,)).fetchone()["n"]
        self.assertEqual(count(),0)
        e["consent"]=False;self.assertEqual(call().status_code,404);e["consent"]=True
        self.assertEqual(call({}).status_code,401)
        self.assertEqual(count(),0)
        with ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(lambda _:call(),range(2)))
        self.assertTrue(all(r.status_code==200 for r in results))
        self.assertEqual(sorted(r.json()["admission"] for r in results),["fictional_admission_recorded","replay_noop"])
        self.assertTrue(all(not r.json()["committed"] and not r.json()["sent"] for r in results))
        self.assertEqual(count(),1)
        e["evidenceDigest"]="c"*64;self.assertEqual(call().status_code,409);self.assertEqual(count(),1)
        e["evidenceDigest"]="d"*64;e["fresh"]=False;self.assertEqual(call().status_code,404)
        with connect() as db:
            row=db.execute("SELECT * FROM bfit_synthetic.app_intent_admission WHERE tenant=%s",(tenant,)).fetchone()
            self.assertEqual(row["evidence_digest"],"d"*64)
            self.assertNotIn("not-stored",str(row));self.assertNotIn(key,str(row));self.assertNotIn(csrf,str(row))
            self.assertFalse(db.execute("SELECT has_table_privilege('bfit_fixture_reader','bfit_synthetic.app_intent_admission','SELECT') allowed").fetchone()["allowed"])
            with self.assertRaises(psycopg.Error):db.execute("DELETE FROM bfit_synthetic.app_intent_admission")
        self.assertEqual(count(),1)
if __name__=="__main__":unittest.main()
