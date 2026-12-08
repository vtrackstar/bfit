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

    @unittest.skipUnless(os.environ.get("BFIT_COMPLETED_NATIVE_FIXTURE"),"native completed workout capture required")
    def test_completed_workout_history(self):
        with connect() as db:migrate(db)
        fixture=json.loads(Path(os.environ["BFIT_COMPLETED_NATIVE_FIXTURE"]).read_text())
        rows=fixture["rows"];self.assertEqual(len(json.loads(rows[0][1])["history"]),1)
        subject="fixture-native-completed-owner";tenant="fixture-native-completed-tenant";now=1000000
        sessions={"a"*64:dict(actor=subject,tenant=tenant,role="client",revoked=False,verifiedAt=now,expires=now+10000,csrf="b"*64),"c"*64:dict(actor=subject,tenant=tenant,role="client",revoked=False,verifiedAt=now,expires=now+10000,csrf="d"*64)}
        app=create_private_app(session=sessions.get,resource=lambda _:None,evidence=lambda *_:None,clock=lambda:now,fictional=True,training_sync_enabled=True,training_sync_review=review_native_candidate)
        a={"Cookie":COOKIE+"="+"a"*64,"Origin":ORIGIN,"X-BFit-CSRF":"b"*64}
        b={"Cookie":COOKIE+"="+"c"*64,"Origin":ORIGIN,"X-BFit-CSRF":"d"*64}
        path="/v1/private/training-sync"
        def proof(intent,expected,prior,candidate):
            base=snapshot_hash(subject,expected,prior)
            return dict(operation="reserve",intent=intent,baseDigest=base,remoteDigest=base,localDigest=snapshot_hash(subject,expected+1,candidate))
        with TestClient(app,base_url=ORIGIN) as c:
            def attempt(intent,expected,prior,candidate,headers=a):
                p=proof(intent,expected,prior,candidate)
                self.assertEqual(c.post(path+"/receipt",headers=headers,json=p).status_code,200)
                return p,c.post(path+"/snapshot",headers=headers,json=dict(intent=intent,expected=expected,rows=candidate,consent=True))
            p,result=attempt("fixture-completed-held",0,[],rows+fixture["holds"])
            self.assertEqual(result.status_code,409)
            self.assertEqual(c.post(path+"/receipt",headers=a,json=p|{"operation":"abandon"}).status_code,200)
            p,result=attempt("fixture-completed-good",0,[],rows)
            self.assertEqual(result.status_code,200,result.text)
            second=c.get(path+"/snapshot",headers=b).json()
            self.assertEqual(second["payload"],rows);self.assertEqual(second["revision"],1)
            trimmed=json.loads(rows[0][1]);trimmed["history"]=[]
            candidate=[[rows[0][0],json.dumps(trimmed,separators=(",",":"))]]
            p,result=attempt("fixture-completed-trimmed",1,rows,candidate,b)
            self.assertEqual(result.status_code,409)
            self.assertEqual(c.get(path+"/snapshot",headers=a).json()["payload"],rows)
            self.assertEqual(c.post(path+"/receipt",headers=b,json=p|{"operation":"abandon"}).status_code,200)

    @unittest.skipUnless(os.environ.get("BFIT_STRENGTH_RUN_CAPTURE") and os.environ.get("BFIT_PISTOL_CAPTURE"),"all four native history captures required")
    def test_all_guides_and_privacy_recovery(self):
        with connect() as db:migrate(db)
        rows=sorted(json.loads(Path(os.environ["BFIT_STRENGTH_RUN_CAPTURE"]).read_text())+json.loads(Path(os.environ["BFIT_PISTOL_CAPTURE"]).read_text()))
        self.assertEqual(len(rows),4)
        subject="fixture-all-native-owner";tenant="fixture-all-native-tenant";now=1000000
        sessions={k*64:dict(actor=subject,tenant=tenant,role="client",revoked=False,verifiedAt=now,expires=now+10000,csrf=v*64) for k,v in (("a","b"),("c","d"))}
        app=create_private_app(session=sessions.get,resource=lambda _:None,evidence=lambda *_:None,clock=lambda:now,fictional=True,training_sync_enabled=True,training_sync_review=review_native_candidate)
        a={"Cookie":COOKIE+"="+"a"*64,"Origin":ORIGIN,"X-BFit-CSRF":"b"*64}
        b={"Cookie":COOKIE+"="+"c"*64,"Origin":ORIGIN,"X-BFit-CSRF":"d"*64}
        path="/v1/private/training-sync"
        def proof(intent,expected,prior,candidate):
            base=snapshot_hash(subject,expected,prior)
            return dict(operation="reserve",intent=intent,baseDigest=base,remoteDigest=base,localDigest=snapshot_hash(subject,expected+1,candidate))
        with TestClient(app,base_url=ORIGIN) as c:
            p=proof("fixture-all-native-good",0,[],rows)
            self.assertEqual(c.post(path+"/receipt",headers=a,json=p).status_code,200)
            self.assertEqual(c.get(path+"/control",headers=b).json()["pending"]["intent"],p["intent"])
            saved=c.post(path+"/snapshot",headers=a,json=dict(intent=p["intent"],expected=0,rows=rows,consent=True))
            self.assertEqual(saved.status_code,200,saved.text)
            self.assertEqual(c.get(path+"/snapshot",headers=b).json()["payload"],rows)
            self.assertEqual(c.post(path+"/export",headers=b,json={"confirmed":True}).json()["snapshot"]["payload"],rows)
            for n,key in enumerate(k for k,_ in rows):
                trimmed=[pair for pair in rows if pair[0]!=key]
                p=proof("fixture-all-native-missing-"+str(n),1,rows,trimmed)
                self.assertEqual(c.post(path+"/receipt",headers=b,json=p).status_code,200)
                self.assertEqual(c.post(path+"/snapshot",headers=b,json=dict(intent=p["intent"],expected=1,rows=trimmed,consent=True)).status_code,409)
                self.assertEqual(c.post(path+"/receipt",headers=b,json=p|{"operation":"abandon"}).status_code,200)
            p=proof("fixture-all-native-pending",1,rows,rows)
            self.assertEqual(c.post(path+"/receipt",headers=a,json=p).status_code,200)
            self.assertEqual(c.post(path+"/control",headers=b,json={"operation":"pause","confirmed":True}).json()["state"],"paused")
            self.assertEqual(c.post(path+"/receipt",headers=a,json=p|{"operation":"readback"}).json()["status"],"already-abandoned")
            self.assertEqual(c.get(path+"/snapshot",headers=a).json()["payload"],rows)
