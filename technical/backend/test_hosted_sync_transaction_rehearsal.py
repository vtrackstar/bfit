import tempfile
import sqlite3
import unittest
from pathlib import Path
from copy import deepcopy
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from .hosted_sync_transaction_rehearsal import initialize,attempt

class TransactionTest(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path=Path(self.tmp.name)/"fictional.sqlite"
        initialize(self.path)
        self.now=1700000000
        self.subject="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
        self.sid="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
        self.req="cccccccc-cccc-4ccc-8ccc-cccccccccccc"
        self.proof=dict(verified=True,iss="https://plymigufepnnlzgybpuh.supabase.co/auth/v1",aud="authenticated",sub=self.subject,session_id=self.sid,iat=self.now-10,exp=self.now+300,alg="ES256")
        self.intent=dict(subject=self.subject,sessionId=self.sid,epoch=3,consent=True,operation="sync",expectedRevision=9,expires=self.now+60,requestId=self.req,payloadDigest="a"*64)
        self.sql("INSERT INTO state VALUES(?,?,?,?,?,?)",(self.subject,3,9,0,1,"active"))
        self.sql("INSERT INTO sessions VALUES(?,?,?,?)",(self.sid,self.subject,1,self.now+300))
    def sql(self,q,args=()):
        with closing(sqlite3.connect(self.path)) as db, db:
            return db.execute(q,args).fetchall()
    def run_attempt(self,changes=None,**kw):
        intent=deepcopy(self.intent)
        intent.update(changes or {})
        r=attempt(self.path,self.proof,intent,self.now,fictional=True,**kw)
        self.assertFalse(r["liveWriteAuthorized"])
        self.assertFalse(r["releaseAdmission"])
        return r["status"]
    def assert_state(self,revision,count):
        self.assertEqual(self.sql("SELECT revision FROM state"),[(revision,)])
        self.assertEqual(self.sql("SELECT count(*) FROM receipts"),[(count,)])
    def test_commit_and_replay_after_reopen(self):
        self.assertEqual(self.run_attempt(),"fixture-committed")
        self.assertEqual(self.run_attempt(),"fixture-replay-noop")
        self.assert_state(10,1)
    def test_lost_ack_and_changed_digest(self):
        self.run_attempt()
        self.assertEqual(self.run_attempt({"payloadDigest":"b"*64}),"review-required")
        self.assertEqual(self.run_attempt(),"fixture-replay-noop")
        self.assert_state(10,1)
    def test_rollback(self):
        self.assertEqual(self.run_attempt(interrupt=True),"review-required")
        self.assert_state(9,0)
        self.assertEqual(self.run_attempt(),"fixture-committed")
    def test_competing_requests(self):
        with ThreadPoolExecutor(max_workers=2) as pool:
            results=list(pool.map(lambda x:self.run_attempt({"requestId":x}),[self.req,"dddddddd-dddd-4ddd-8ddd-dddddddddddd"]))
        self.assertCountEqual(results,["fixture-committed","review-required"])
        self.assert_state(10,1)
    def test_concurrent_duplicate(self):
        with ThreadPoolExecutor(max_workers=2) as pool:
            results=list(pool.map(lambda _:self.run_attempt(),range(2)))
        self.assertCountEqual(results,["fixture-committed","fixture-replay-noop"])
        self.assert_state(10,1)
    def test_revoked_session_denies_replay(self):
        self.run_attempt()
        self.sql("UPDATE sessions SET active=0")
        self.assertEqual(self.run_attempt(),"review-required")
        self.assert_state(10,1)
    def test_pause_between_review_and_commit(self):
        self.sql("UPDATE state SET lifecycle='paused'")
        self.assertEqual(self.run_attempt(),"review-required")
        self.assert_state(9,0)
    def test_safety_hold(self):
        self.sql("UPDATE state SET safety=1")
        self.assertEqual(self.run_attempt(),"review-required")
        self.assert_state(9,0)
    def test_epoch_change(self):
        self.sql("UPDATE state SET epoch=4")
        self.assertEqual(self.run_attempt(),"review-required")
        self.assert_state(9,0)
    def test_foreign_session(self):
        self.sql("UPDATE sessions SET subject=?",(self.req,))
        self.assertEqual(self.run_attempt(),"review-required")
        self.assert_state(9,0)
    def test_live_disabled(self):
        r=attempt(self.path,self.proof,self.intent,self.now)
        self.assertEqual(r["status"],"review-required")
        self.assert_state(9,0)
if __name__=="__main__":unittest.main()
