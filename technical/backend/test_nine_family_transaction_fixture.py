import copy,os,unittest,time
from psycopg.types.json import Jsonb
from .store import connect
from .contracts import Hold
from .nine_family_transaction_fixture import setup,review_transaction
from .nine_family_server_preflight import KEYS,snapshot_digest,candidate_digest
S="fixture-nine-atomic";T="fixture-nine-tenant";I="fixture-nine-intent"
def observed(db):
    return [db.execute("SELECT * FROM pg_temp."+name+" ORDER BY 1,2").fetchall() for name in ("nine_review_account","nine_review_receipt","nine_review_history")]
def sample():
    base=dict(subject=S,revision=1,quarantined=False,rows=[[k,'{"fictional":true}'] for k in sorted(KEYS)])
    local=copy.deepcopy(base);local["revision"]=2;local["rows"][-1][1]='{"fictional":true,"note":"Café 😀"}'
    remote=copy.deepcopy(base);candidate=copy.deepcopy(local["rows"])
    binding=dict(subject=S,tenant=T,epoch=2,intent=I,scope="self-training-records",baseRevision=1,localRevision=2,remoteRevision=1,baseDigest=snapshot_digest(base,S),localDigest=snapshot_digest(local,S),remoteDigest=snapshot_digest(remote,S),candidateDigest=candidate_digest(S,candidate),recordCount=len(candidate))
    receipt={k:v for k,v in binding.items() if k not in ("scope","recordCount")}|{"state":"open","controlRevision":3}
    identity=dict(subject=S,tenant=T,epoch=2,verified=True,fresh=True,sessionActive=True)
    control=dict(state="not-paused",revision=3)
    return base,local,remote,candidate,binding,receipt,identity,control
def seed(db):
    setup(db,fictional=True)
    base,local,remote,candidate,b,receipt,identity,control=sample()
    db.execute("INSERT INTO pg_temp.nine_review_account VALUES (%s,%s,%s,%s,%s)",(T,S,Jsonb(identity),Jsonb(control),Jsonb(remote)))
    db.execute("INSERT INTO pg_temp.nine_review_receipt(tenant,subject,intent,receipt) VALUES (%s,%s,%s,%s)",(T,S,I,Jsonb(receipt)))
    return dict(binding=b,base=base,local=local,candidate=candidate,review=lambda b,*_:dict(binding=b,nativeValid=True,observedHistoryPreserved=True,safetyClear=True,attemptAbsent=True),fictional=True)
@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN"),"local disposable PostgreSQL required")
class AtomicTests(unittest.TestCase):
    def test_exact_nine_rows_and_idempotent_readback(self):
        start=time.perf_counter()
        with connect() as db:
            with db.transaction(force_rollback=True):
                q=seed(db);out=review_transaction(db,**q)
                self.assertEqual(out["status"],"fixture-transaction-reviewed");self.assertFalse(out["uploadAuthorized"]);self.assertEqual(out["revision"],2)
                self.assertEqual(db.execute("SELECT payload FROM pg_temp.nine_review_history").fetchone()["payload"],q["candidate"])
                before=observed(db);self.assertEqual(review_transaction(db,**q)["status"],"fixture-replay-noop");self.assertEqual(observed(db),before)
                bad=copy.deepcopy(q);bad["binding"]["intent"]="fixture-other";self.assertRaises(Hold,review_transaction,db,**bad)
                bad=copy.deepcopy(q);bad["candidate"][0][1]="{}";self.assertRaises(Hold,review_transaction,db,**bad);self.assertEqual(observed(db),before)
            self.assertIsNone(db.execute("SELECT to_regclass('pg_temp.nine_review_history') AS t").fetchone()["t"])
        print("BFIT_NINE_ATOMIC_REHEARSAL",dict(rows=9,elapsed_ms=round((time.perf_counter()-start)*1000,2),scope="fictional temporary tables, rollback only"))
    def test_failure_after_writes_rollback(self):
        with connect() as db,db.transaction(force_rollback=True):
            q=seed(db);before=observed(db)
            def fail(d):raise Hold("simulated lost final check")
            with self.assertRaises(Hold):review_transaction(db,**q,final_check=fail)
            self.assertEqual(observed(db),before)
            for statement in ("UPDATE pg_temp.nine_review_account SET identity=jsonb_set(identity,'{sessionActive}','false')","UPDATE pg_temp.nine_review_account SET control=jsonb_set(control,'{revision}','4')","UPDATE pg_temp.nine_review_receipt SET receipt=jsonb_set(receipt,'{state}','\"abandoned\"')","UPDATE pg_temp.nine_review_history SET payload='[]'"):
                with self.subTest(statement=statement):
                    with self.assertRaises(Hold):review_transaction(db,**q,final_check=lambda d:d.execute(statement))
                    self.assertEqual(observed(db),before)
            self.assertEqual(review_transaction(db,**q)["status"],"fixture-transaction-reviewed")
    def test_stale_state_and_foreign_account(self):
        with connect() as db,db.transaction(force_rollback=True):
            q=seed(db)
            for statement in ("UPDATE pg_temp.nine_review_account SET identity=jsonb_set(identity,'{sessionActive}','false')","UPDATE pg_temp.nine_review_account SET control=jsonb_set(control,'{state}','\"paused\"')","UPDATE pg_temp.nine_review_account SET remote=jsonb_set(remote,'{revision}','2')","UPDATE pg_temp.nine_review_receipt SET receipt=jsonb_set(receipt,'{state}','\"abandoned\"')"):
                with db.transaction(force_rollback=True):
                    db.execute(statement);before=observed(db)
                    with self.assertRaises(Hold):review_transaction(db,**q)
                    self.assertEqual(observed(db),before)
            bad=copy.deepcopy(q);bad["binding"]["subject"]="fixture-foreign";before=observed(db)
            with self.assertRaises(Hold):review_transaction(db,**bad)
            self.assertEqual(observed(db),before)
            with self.assertRaises(Hold):review_transaction(db,**dict(q,fictional=False))
if __name__=="__main__":unittest.main()
