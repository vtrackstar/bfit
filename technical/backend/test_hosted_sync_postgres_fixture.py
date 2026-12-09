"""Disposable PostgreSQL concurrency rehearsal. No provider or customer data."""
import os, subprocess, unittest
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

DSN="postgresql://bfit_fixture:local_fixture_only@127.0.0.1:5432/bfit_sync_test"
A="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
S="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
R="cccccccc-cccc-4ccc-8ccc-cccccccccccc"
T="dddddddd-dddd-4ddd-8ddd-dddddddddddd"

def sql(query):
    if os.environ.get("CI")!="true" or os.environ.get("BFIT_DISPOSABLE_SYNC_DB")!="1":
        raise RuntimeError("Disposable CI database only")
    return subprocess.run(["psql","-X","-qAt","-v","ON_ERROR_STOP=1",DSN,"-c",query],capture_output=True,text=True,check=True,timeout=20).stdout.strip()

def call(request=R,digest="a"*64,parent=9,sid=S):
    return f"SELECT bfit_sync_fixture.attempt('{A}','{sid}',3,'{request}','{digest}',{parent},1700000000,1700000060,true);"

class PostgresTest(unittest.TestCase):
    def setUp(self):
        sql(f"TRUNCATE bfit_sync_fixture.receipt,bfit_sync_fixture.session,bfit_sync_fixture.account; INSERT INTO bfit_sync_fixture.account VALUES('{A}',3,9,true,'active',false); INSERT INTO bfit_sync_fixture.session VALUES('{S}','{A}',true,1700000300);")
    def state(self,revision,count):
        self.assertEqual(sql("SELECT revision FROM bfit_sync_fixture.account;"),str(revision))
        self.assertEqual(sql("SELECT count(*) FROM bfit_sync_fixture.receipt;"),str(count))
    def race(self,queries):
        gate=Barrier(2,timeout=5)
        def run(q):
            gate.wait()
            return sql(q)
        with ThreadPoolExecutor(max_workers=2) as pool:return list(pool.map(run,queries))
    def test_duplicate(self):
        self.assertCountEqual(self.race([call(),call()]),["fixture-committed","fixture-replay-noop"])
        self.state(10,1)
    def test_competing(self):
        self.assertCountEqual(self.race([call(),call(T)]),["fixture-committed","review-required"])
        self.state(10,1)
    def test_changed_digest(self):
        self.assertEqual(sql(call()),"fixture-committed")
        self.assertEqual(sql(call(digest="b"*64)),"review-required")
        self.state(10,1)
    def test_rollback(self):
        sql("BEGIN;"+call()+"ROLLBACK;")
        self.state(9,0)
        self.assertEqual(sql(call()),"fixture-committed")
    def test_revocation(self):
        sql("UPDATE bfit_sync_fixture.session SET active=false;")
        self.assertEqual(sql(call()),"review-required")
        self.state(9,0)
    def test_replay_after_revocation(self):
        sql(call())
        sql("UPDATE bfit_sync_fixture.session SET active=false;")
        self.assertEqual(sql(call()),"review-required")
        self.state(10,1)
    def test_lifecycle_and_safety(self):
        for mutation in ["lifecycle='paused'","enabled=false","safety_hold=true","epoch=4"]:
            with self.subTest(mutation=mutation):
                self.setUp()
                sql("UPDATE bfit_sync_fixture.account SET "+mutation)
                self.assertEqual(sql(call()),"review-required")
                self.state(9,0)
    def test_unknown_session(self):
        self.assertEqual(sql(call(sid=T)),"review-required")
        self.state(9,0)
    def test_public_permissions(self):
        sql("CREATE ROLE bfit_fixture_untrusted NOLOGIN;")
        try:
            self.assertEqual(sql("SELECT has_schema_privilege('bfit_fixture_untrusted','bfit_sync_fixture','USAGE');"),"f")
            self.assertEqual(sql("SELECT has_function_privilege('bfit_fixture_untrusted','bfit_sync_fixture.attempt(uuid,uuid,bigint,uuid,text,bigint,bigint,bigint,boolean)','EXECUTE');"),"f")
        finally:sql("DROP ROLE bfit_fixture_untrusted;")
if __name__=="__main__":unittest.main()
