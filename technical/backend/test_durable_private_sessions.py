import os,secrets,unittest
from threading import Event
from fastapi.testclient import TestClient
from .private_http import create_private_app,COOKIE,ORIGIN
from .app_progress import record_summary,recovery_operation,read_summary
from .app_intent import record_admission
from concurrent.futures import ThreadPoolExecutor
from .store import connect,migrate
from .private_sessions import ISSUER,AUDIENCE,digest
from .durable_private_sessions import DurableFixtureSessions

@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN"),"dedicated local PostgreSQL required")
class DurableSessionTests(unittest.TestCase):
    def test_cross_instance_authority(self):
        with connect() as db:migrate(db)
        now=[1700000000000]
        tenant="fixture-durable-session-tenant";owner="fixture-durable-session-owner"
        account=dict(tenant=tenant,actor=owner,role="client",enabled=True,epoch=1)
        handle="a"*64
        proof=dict(issuer=ISSUER,audience=AUDIENCE,subject=owner,tenant=tenant,proofId="fixture-durable-proof-a",verified=True,verifiedAt=now[0],expires=now[0]+300000,epoch=1)
        key=secrets.token_bytes(32)
        def worker(k=key):
            return DurableFixtureSessions(generation_key=k,proof_resolver=lambda h:proof.copy() if h==handle else None,account_resolver=lambda t,a:account.copy() if (t,a)==(tenant,owner) else None,clock=lambda:now[0],fictional=True)
        a,b=worker(),worker()
        with self.assertRaises(ValueError):a.issue(handle)
        generation=a.activate_generation(fictional=True)
        self.assertEqual(b.activate_generation(expected=generation,fictional=True),generation)
        def attempt(w):
            try:return w.issue(handle)
            except ValueError:return None
        with ThreadPoolExecutor(max_workers=2) as pool:
            issued=list(pool.map(attempt,[a,b]))
        self.assertEqual(sum(x is not None for x in issued),1)
        first=next(x for x in issued if x)
        self.assertEqual(a.resolve(first["token"]),b.resolve(first["token"]))
        self.assertEqual(b.resolve(first["token"])["csrf"],first["csrf"])
        self.assertIsNone(worker(secrets.token_bytes(32)).resolve(first["token"]))
        with connect() as db:
            row=db.execute("SELECT * FROM bfit_synthetic.app_session_authority WHERE token_digest=%s",(digest(first["token"]),)).fetchone()
            self.assertIsNotNone(row)
            self.assertNotIn(first["token"],row.values());self.assertNotIn(first["csrf"],row.values())
            self.assertFalse(db.execute("SELECT has_table_privilege('bfit_fixture_reader','bfit_synthetic.app_session_authority','SELECT') allowed").fetchone()["allowed"])
        proof.update(proofId="fixture-durable-proof-b")
        second=b.issue(handle,replace=first["token"])
        self.assertIsNone(a.resolve(first["token"]));self.assertIsNotNone(a.resolve(second["token"]))
        self.assertFalse(a.revoke(second["token"],first["csrf"]))
        self.assertTrue(a.revoke(second["token"],second["csrf"]))
        self.assertIsNone(b.resolve(second["token"]))
        with self.assertRaises(ValueError):worker(secrets.token_bytes(32)).issue(handle)
        proof.update(proofId="fixture-durable-proof-c")
        third=a.issue(handle)
        account["epoch"]=2
        self.assertIsNone(b.resolve(third["token"]))
        proof.update(proofId="fixture-durable-proof-d",epoch=2)
        fourth=b.issue(handle)
        self.assertEqual(a.revoke_account(tenant,owner),1)
        self.assertIsNone(b.resolve(fourth["token"]))
        proof.update(proofId="fixture-durable-proof-e")
        fifth=a.issue(handle)
        c=worker(secrets.token_bytes(32))
        with self.assertRaises(ValueError):c.activate_generation(expected="0"*64,fictional=True)
        rotated=c.activate_generation(expected=generation,fictional=True)
        self.assertNotEqual(rotated,generation)
        self.assertIsNone(a.resolve(fifth["token"]))
        self.assertIsNone(c.resolve(fifth["token"]))
        with self.assertRaises(ValueError):a.revoke_account(tenant,owner)
        with self.assertRaises(ValueError):c.issue(handle) # consumed proof remains fenced
        proof.update(proofId="fixture-durable-proof-f")
        sixth=c.issue(handle)
        self.assertIsNone(a.resolve(sixth["token"]))
        self.assertIsNotNone(c.resolve(sixth["token"]))
        now[0]+=300001
        self.assertIsNone(c.resolve(sixth["token"]))
        self.assertIsNone(attempt(c))
        # Actual HTTP race: revoke after admission but before domain transaction checks.
        proof.update(proofId="fixture-durable-proof-g",verifiedAt=now[0],expires=now[0]+300000)
        seventh=c.issue(handle)
        source=dict(tenant=tenant,owner=owner,revision="fixture-source-a",verified=True,fresh=True,fields={"session-count":2,"planned-session-count":None,"training-minutes":45})
        entered=Event();resume=Event();pause=[False]
        def factory(token,expected):
            guard=c.transaction_guard(token,expected)
            def check(db):
                if pause[0]:
                    entered.set()
                    if not resume.wait(10):raise RuntimeError("Fixture synchronization timed out")
                guard(db)
            return check
        app=create_private_app(session=c.resolve,resource=lambda _:None,evidence=lambda *_:None,clock=lambda:now[0],fictional=True,progress_source=lambda *_:source,plan_source=lambda *_:None,ui_order="fixture-order",revoke_session=c.revoke,session_guard_factory=factory)
        def call(method,path,headers,body=None):
            with TestClient(app,base_url=ORIGIN) as client:
                return client.request(method,path,headers=headers,**({"json":body} if body is not None else {}))
        path="/v1/private/progress"
        headers={"Cookie":COOKIE+"="+seventh["token"]}
        scope=call("GET","/v1/private/ui-context",headers).json()["scope"]
        write=headers|{"Origin":ORIGIN,"X-BFit-CSRF":seventh["csrf"],"X-BFit-UI-Scope":scope}
        intent="fixture-guarded-intent-a"
        self.assertEqual(call("POST",path+"/recovery",write,{"operation":"reserve","intent":intent}).status_code,200)
        request=dict(expected=0,intent=intent,sourceRevision=source["revision"],selected=["session-count"],confirmation=dict(fields={"session-count":2},consent=True,recipient="self-only"))
        pause[0]=True
        with ThreadPoolExecutor(max_workers=2) as pool:
            future=pool.submit(call,"POST",path,write,request)
            try:
                self.assertTrue(entered.wait(10))
                self.assertTrue(c.revoke(seventh["token"],seventh["csrf"]))
            finally:resume.set()
            self.assertEqual(future.result(timeout=15).status_code,401)
        ident=dict(tenant=tenant,actor=owner,role="client",verified=True,fresh=True,online=True)
        self.assertEqual(read_summary(tenant,owner,ident,fictional=True)["status"],"no_summary")
        self.assertEqual(recovery_operation(tenant,owner,ident,"read",fictional=True)["intent"],intent)
        # The revoked credential cannot reserve, close or record service admission.
        with self.assertRaises(PermissionError):
            recovery_operation(tenant,owner,ident,"abandon",intent,fictional=True,session_guard=c.transaction_guard(seventh["token"],{"actor":owner}))
        row=dict(tenant=tenant,intent="fixture-guarded-admission",actor=owner,object_id="fixture-object",revision="fixture-rev",action="check-in",evidence_digest="a"*64)
        with self.assertRaises(PermissionError):
            record_admission(row,fictional=True,session_guard=c.transaction_guard(seventh["token"],{"actor":owner}))
        with connect() as db:
            self.assertIsNone(db.execute("SELECT 1 FROM bfit_synthetic.app_intent_admission WHERE tenant=%s AND intent=%s",(tenant,row["intent"])).fetchone())
        # Commit-first ordering: a revocation on another worker cannot cross a guarded write.
        proof.update(proofId="fixture-durable-proof-h")
        eighth=c.issue(handle);expected=c.resolve(eighth["token"])
        entered.clear();resume.clear();revoker_started=Event()
        guarded=c.transaction_guard(eighth["token"],expected)
        def held_guard(db):
            guarded(db)
            if not entered.is_set():
                entered.set()
                if not resume.wait(10):raise RuntimeError("Fixture synchronization timed out")
        proposed=dict(request,tenant=tenant,owner=owner,confirmation=dict(request["confirmation"],tenant=tenant,owner=owner,sourceRevision=source["revision"],expected=0))
        def revoke():
            revoker_started.set()
            return c.revoke(eighth["token"],eighth["csrf"])
        with ThreadPoolExecutor(max_workers=2) as pool:
            saved=pool.submit(record_summary,proposed,ident,source,fictional=True,require_reservation=True,session_guard=held_guard)
            try:
                self.assertTrue(entered.wait(10))
                revoked=pool.submit(revoke)
                self.assertTrue(revoker_started.wait(10))
                self.assertFalse(revoked.done())
            finally:resume.set()
            self.assertEqual(saved.result(timeout=15)["status"],"fictional_summary_recorded")
            self.assertTrue(revoked.result(timeout=15))
        self.assertIsNone(c.resolve(eighth["token"]))
        self.assertEqual(read_summary(tenant,owner,ident,fictional=True)["revision"],1)
        self.assertEqual(recovery_operation(tenant,owner,ident,"verify",intent,fictional=True)["status"],"recovery-verified")
if __name__=="__main__":unittest.main()
