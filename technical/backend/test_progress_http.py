import os,unittest
from concurrent.futures import ThreadPoolExecutor
from fastapi.testclient import TestClient
from .private_http import create_private_app,COOKIE,ORIGIN
from .private_sessions import FixtureSessions,ISSUER,AUDIENCE
from .store import connect,migrate
@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN"),"dedicated local PostgreSQL required")
class ProgressHTTPTests(unittest.TestCase):
    def test_progress_transport(self):
        with connect() as db:migrate(db)
        now=1000000;tenant="fixture-sync-tenant";owner="fixture-sync-owner";handle="a"*64
        account=dict(tenant=tenant,actor=owner,role="client",enabled=True,epoch=1)
        proof=dict(issuer=ISSUER,audience=AUDIENCE,subject=owner,tenant=tenant,proofId="fixture-proof-sync",verified=True,verifiedAt=now,expires=now+600000,epoch=1)
        registry=FixtureSessions(proof_resolver=lambda k:proof if k==handle else None,account_resolver=lambda *_:account,clock=lambda:now,fictional=True)
        issued=registry.issue(handle)
        source=dict(tenant=tenant,owner=owner,revision="fixture-source-a",verified=True,fresh=True,fields={"session-count":2,"planned-session-count":None,"training-minutes":45})
        app=create_private_app(session=registry.resolve,resource=lambda _:None,evidence=lambda *_:None,clock=lambda:now,fictional=True,progress_source=lambda *_:source,revoke_session=registry.revoke)
        headers={"Cookie":COOKIE+"="+issued["token"]};write=headers|{"Origin":ORIGIN,"X-BFit-CSRF":issued["csrf"]}
        path="/v1/private/progress";selected=["session-count","planned-session-count"]
        def call(method,path=path,headers=headers,body=None):
            with TestClient(app,base_url=ORIGIN) as c:
                return c.request(method,path,headers=headers,**({"json":body} if body is not None else {}))
        def count():
            with connect() as db:return db.execute("SELECT count(*) AS n FROM bfit_synthetic.app_progress_summary WHERE tenant=%s",(tenant,)).fetchone()["n"]
        self.assertEqual(call("GET").json()["status"],"no_summary")
        self.assertEqual(call("GET",headers={}).status_code,401)
        self.assertEqual(call("POST",path+"/preview",headers,{"selected":selected}).status_code,401)
        self.assertEqual(call("POST",path+"/preview",write,{"selected":selected,"owner":"fixture-other"}).status_code,400)
        preview=call("POST",path+"/preview",write,{"selected":selected})
        self.assertEqual(preview.status_code,200)
        p=preview.json();self.assertEqual(p["expected"],0);self.assertEqual(p["fields"],{"session-count":2,"planned-session-count":None});self.assertFalse(p["consent"]);self.assertFalse(p["saved"]);self.assertEqual(count(),0)
        self.assertEqual(preview.headers["cache-control"],"no-store, private")
        request=dict(expected=p["expected"],intent="fixture-sync-intent",sourceRevision=p["sourceRevision"],selected=selected,confirmation=dict(fields=p["fields"],consent=True,recipient="self-only"))
        for patch in (dict(owner="fixture-other"),dict(confirmation=dict(request["confirmation"],consent=False)),dict(confirmation=dict(request["confirmation"],recipient="fixture-coach"))):
            self.assertEqual(call("POST",path,write,request|patch).status_code,400)
        unknown=call("POST",path+"/receipt",write,{"intent":request["intent"]})
        self.assertEqual(unknown.status_code,200);self.assertIsNone(unknown.json()["committed"])
        self.assertEqual(call("POST",path+"/receipt",headers,{"intent":request["intent"]}).status_code,401)
        self.assertEqual(call("POST",path+"/receipt",write,{"intent":request["intent"],"owner":"fixture-other"}).status_code,400)
        source["fields"]["session-count"]=3
        self.assertEqual(call("POST",path,write,request).status_code,409)
        source["fields"]["session-count"]=2;self.assertEqual(count(),0)
        with ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(lambda _:call("POST",path,write,request),range(2)))
        self.assertEqual(sorted(r.json()["status"] for r in results),["fictional_summary_recorded","replay_noop"]);self.assertEqual(count(),1)
        self.assertEqual(call("POST",path,write,request|{"intent":"fixture-stale"}).status_code,409)
        receipt=call("POST",path+"/receipt",write,{"intent":request["intent"]})
        self.assertEqual(receipt.status_code,200);self.assertTrue(receipt.json()["committed"]);self.assertEqual(receipt.json()["revision"],1)
        self.assertNotIn("fields",receipt.json());self.assertEqual(receipt.headers["cache-control"],"no-store, private")
        # The same intent cannot reveal another owner's receipt.
        other="fixture-other"
        foreign=dict(actor=other,tenant=tenant,role="client",revoked=False,verifiedAt=now,expires=now+600000,csrf="b"*64)
        foreign_app=create_private_app(session=lambda _:foreign,resource=lambda _:None,evidence=lambda *_:None,clock=lambda:now,fictional=True,progress_source=lambda *_:None)
        with TestClient(foreign_app,base_url=ORIGIN) as c:
            fr=c.post(path+"/receipt",headers={"Cookie":COOKIE+"="+"a"*64,"Origin":ORIGIN,"X-BFit-CSRF":"b"*64},json={"intent":request["intent"]})
            self.assertEqual(fr.status_code,200);self.assertIsNone(fr.json()["committed"])
        self.assertEqual(call("GET").json()["fields"],p["fields"])
        self.assertFalse(call("GET").json()["sharedWithCoach"]);self.assertFalse(call("GET").json()["trainingAuthorized"])
        source["owner"]="fixture-other"
        self.assertEqual(call("POST",path+"/preview",write,{"selected":selected}).status_code,404)
        self.assertEqual(count(),1)
        source["owner"]=owner
        # Live account epoch change invalidates even exact previously admitted request.
        account["epoch"]=2
        self.assertEqual(call("GET").status_code,401)
        self.assertEqual(call("POST",path,write,request).status_code,401)
        self.assertEqual(call("POST",path+"/receipt",write,{"intent":request["intent"]}).status_code,401)
        self.assertEqual(count(),1)
        account["role"]="coach";proof.update(epoch=2,proofId="fixture-proof-coach")
        coach=registry.issue(handle);ch={"Cookie":COOKIE+"="+coach["token"],"Origin":ORIGIN,"X-BFit-CSRF":coach["csrf"]}
        self.assertEqual(call("GET",headers=ch).status_code,404)
        self.assertEqual(call("POST",path+"/preview",ch,{"selected":selected}).status_code,404)
        self.assertEqual(count(),1)
if __name__=="__main__":unittest.main()
