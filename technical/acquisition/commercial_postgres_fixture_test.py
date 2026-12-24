"""Local PostgreSQL 16 qualification only; no hosted connections."""
import os, unittest
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import psycopg
from psycopg.types.json import Jsonb

DSN='postgresql://bfit_fixture:local_fixture_only@127.0.0.1:5432/bfit_synthetic'
def connect():
    if os.environ.get('BFIT_SYNTHETIC_DSN')!=DSN:
        raise RuntimeError('exact local disposable CI DSN required')
    return psycopg.connect(DSN,autocommit=True)
def claim(db,event):
    return db.execute('SELECT commercial_fixture.claim(%s)',(Jsonb(event),)).fetchone()[0]

class PostgresOutbox(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with connect() as db:
            db.execute(Path(__file__).with_name('commercial_postgres_fixture.sql').read_text())
    @classmethod
    def tearDownClass(cls):
        with connect() as db:
            db.execute('DROP SCHEMA commercial_fixture CASCADE')
            db.execute('DROP ROLE commercial_fixture_worker, commercial_fixture_browser')
    def setUp(self):
        self.db=connect()
        self.addCleanup(self.db.close)
        self.db.execute('TRUNCATE commercial_fixture.events,commercial_fixture.outbox,commercial_fixture.orders')
        self.db.execute("INSERT INTO commercial_fixture.orders VALUES ('SYN-order','SYN-session','SYN-account','SYN-customer','SYN-price','foundation','v1',5399,'general','accepted')")
        self.e=dict(event_id='SYN-event',order_id='SYN-order',session_id='SYN-session',account_id='SYN-account',customer_id='SYN-customer',price_id='SYN-price',offer_id='foundation',version='v1',amount=5399,verified=True,status='complete',payment_status='paid',mode='payment',currency='usd',quantity=1,payment_link=None)
    def count(self,table):
        return self.db.execute('SELECT count(*) FROM commercial_fixture.'+table).fetchone()[0]
    def worker(self,event):
        with connect() as db:
            db.execute('SET ROLE commercial_fixture_worker')
            return claim(db,event)
    def test_worker_claim(self):
        self.assertEqual(self.worker(self.e),'claimed')
        self.assertEqual(self.count('outbox'),1)
        self.assertEqual(self.db.execute('SELECT state FROM commercial_fixture.orders').fetchone()[0],'paid')
    def test_browser_denied(self):
        with connect() as db:
            db.execute('SET ROLE commercial_fixture_browser')
            for q in ['SELECT * FROM commercial_fixture.orders','SELECT * FROM commercial_fixture.events','SELECT * FROM commercial_fixture.outbox','UPDATE commercial_fixture.orders SET state=\'paid\'']:
                with self.assertRaises(psycopg.errors.InsufficientPrivilege): db.execute(q)
            with self.assertRaises(psycopg.errors.InsufficientPrivilege): claim(db,self.e)
        self.assertEqual(self.count('events'),0)
    def test_worker_cannot_read_or_write_directly(self):
        with connect() as db:
            db.execute('SET ROLE commercial_fixture_worker')
            with self.assertRaises(psycopg.errors.InsufficientPrivilege): db.execute('SELECT * FROM commercial_fixture.orders')
            with self.assertRaises(psycopg.errors.InsufficientPrivilege): db.execute("UPDATE commercial_fixture.orders SET state='paid'")
    def test_concurrent_different_events(self):
        with ThreadPoolExecutor(max_workers=8) as pool:
            result=list(pool.map(lambda i:self.worker(dict(self.e,event_id='SYN-event'+str(i))),range(16)))
        self.assertEqual(result.count('claimed'),1)
        self.assertEqual(result.count('duplicate-order'),15)
        self.assertEqual(self.count('outbox'),1)
        self.assertEqual(self.count('events'),16)
    def test_concurrent_identical_event(self):
        with ThreadPoolExecutor(max_workers=6) as pool:
            result=list(pool.map(lambda _:self.worker(self.e),range(10)))
        self.assertEqual(result.count('claimed'),1)
        self.assertEqual(result.count('duplicate-event'),9)
        self.assertEqual(self.count('events'),1)
    def test_duplicate_order_event_conflict(self):
        self.worker(self.e)
        e2=dict(self.e,event_id='SYN-next')
        self.assertEqual(self.worker(e2),'duplicate-order')
        self.assertEqual(self.worker(dict(e2,amount=5999)),'hold-event-conflict')
        self.assertEqual(self.count('outbox'),1)
    def test_mismatch_and_unverified(self):
        for key,value in [('account_id','SYN-other'),('customer_id','SYN-other'),('session_id','SYN-other'),('price_id','SYN-other'),('offer_id','speed'),('version','v2'),('amount',5999)]:
            self.assertEqual(self.worker(dict(self.e,**{key:value})),'hold-order-mismatch')
        for key,value in [('verified',False),('currency','eur'),('quantity',True),('payment_status','unpaid'),('amount','5399'),('payment_link','plink_fake')]:
            self.assertEqual(self.worker(dict(self.e,**{key:value})),'hold-unverified')
        self.assertEqual(self.count('events'),0)
    def test_rollback(self):
        with self.assertRaises(RuntimeError):
            with self.db.transaction():
                self.assertEqual(claim(self.db,self.e),'claimed')
                raise RuntimeError('simulated connection failure')
        self.assertEqual(self.count('events'),0)
        self.assertEqual(self.count('outbox'),0)
        self.assertEqual(self.worker(self.e),'claimed')
    def test_cancel_and_inconsistent_paid(self):
        self.db.execute("UPDATE commercial_fixture.orders SET state='canceled'")
        self.assertEqual(self.worker(self.e),'hold-order-state')
        self.db.execute("UPDATE commercial_fixture.orders SET state='paid'")
        self.assertEqual(self.worker(self.e),'hold-reconciliation')
        self.assertEqual(self.count('outbox'),0)
    def test_real_identifier_rejected(self):
        self.assertEqual(self.worker(dict(self.e,event_id='evt_live')),'hold-invalid')

if __name__=='__main__': unittest.main(verbosity=2)
