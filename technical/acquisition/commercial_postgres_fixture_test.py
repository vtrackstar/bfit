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
        self.db.execute('TRUNCATE commercial_fixture.events,commercial_fixture.outbox,commercial_fixture.orders,commercial_fixture.reservations,commercial_fixture.financial_review')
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


    def operation(self,name,*args):
        # fixed names from test source, not request input
        assert name in ('reserve_checkout','bind_checkout','expire_checkout','begin_delivery','finish_delivery','reconcile_financial')
        with connect() as db:
            db.execute('SET ROLE commercial_fixture_worker')
            return db.execute('SELECT commercial_fixture.'+name+'('+','.join(['%s']*len(args))+')',args).fetchone()[0]
    def seed_reservation(self):
        self.db.execute("INSERT INTO commercial_fixture.reservations VALUES ('SYN-new','SYN-account','SYN-customer','SYN-price','foundation','v1',5399,'general',1000,'SYN-idem',NULL,'accepted')")
    def bind_new(self):
        self.seed_reservation()
        self.assertEqual(self.operation('reserve_checkout','SYN-new',100),'reserved-once')
        self.assertEqual(self.operation('bind_checkout','SYN-new','SYN-newsession','SYN-idem',True,1000,101),'bound')
    def new_event(self):
        return dict(self.e,event_id='SYN-new-event',order_id='SYN-new',session_id='SYN-newsession')
    def test_concurrent_checkout_reservation(self):
        self.seed_reservation()
        with ThreadPoolExecutor(max_workers=8) as pool:
            results=list(pool.map(lambda _:self.operation('reserve_checkout','SYN-new',100),range(16)))
        self.assertEqual(results.count('reserved-once'),1)
        self.assertEqual(results.count('reconcile-existing-attempt'),15)
    def test_bound_checkout_is_immutable(self):
        self.bind_new()
        self.assertEqual(self.operation('reserve_checkout','SYN-new',102),'reuse-bound-session')
        self.assertEqual(self.operation('bind_checkout','SYN-new','SYN-other','SYN-idem',True,1000,102),'hold-session-conflict')
        self.assertEqual(self.operation('bind_checkout','SYN-new','SYN-newsession','SYN-wrong',True,1000,102),'hold-binding')
        self.assertEqual(self.count('orders'),2)
        self.assertEqual(self.worker(self.new_event()),'claimed')
    def test_unknown_attempt_cannot_be_recreated_after_expiry(self):
        self.seed_reservation()
        self.assertEqual(self.operation('reserve_checkout','SYN-new',100),'reserved-once')
        self.assertEqual(self.operation('reserve_checkout','SYN-new',1001),'reconcile-existing-attempt')
        self.assertEqual(self.operation('expire_checkout','SYN-new','SYN-unknown',True,'expired-unpaid-terminal',1001),'hold-reconcile')
    def test_late_or_overlong_provider_session_held(self):
        self.seed_reservation()
        self.operation('reserve_checkout','SYN-new',100)
        self.assertEqual(self.operation('bind_checkout','SYN-new','SYN-newsession','SYN-idem',True,1100,101),'hold-expiration-review')
        self.assertEqual(self.count('orders'),1)
        self.assertEqual(self.operation('reserve_checkout','SYN-new',102),'reconcile-existing-attempt')
        self.assertEqual(self.worker(self.new_event()),'hold-order-mismatch')
    def test_expiry_requires_verified_terminal_provider_state(self):
        self.bind_new()
        for verified,status in [(False,'expired-unpaid-terminal'),(True,'open'),(True,'processing')]:
            self.assertEqual(self.operation('expire_checkout','SYN-new','SYN-newsession',verified,status,1001),'hold-reconcile')
        self.assertEqual(self.operation('expire_checkout','SYN-new','SYN-newsession',True,'expired-unpaid-terminal',999),'hold-reconcile')
        self.assertEqual(self.operation('expire_checkout','SYN-new','SYN-newsession',True,'expired-unpaid-terminal',1001),'expired-confirmed')
        self.assertEqual(self.worker(self.new_event()),'hold-order-state')
    def test_paid_order_not_canceled(self):
        self.bind_new()
        self.assertEqual(self.worker(self.new_event()),'claimed')
        self.assertEqual(self.operation('expire_checkout','SYN-new','SYN-newsession',True,'expired-unpaid-terminal',1001),'hold-paid')
    def test_unstarted_expired_order_never_reserves(self):
        self.seed_reservation()
        self.assertEqual(self.operation('reserve_checkout','SYN-new',1000),'hold-expired')
    def test_delivery_concurrency_and_confirmed_result(self):
        self.worker(self.e)
        with ThreadPoolExecutor(max_workers=6) as pool:
            results=list(pool.map(lambda _:self.operation('begin_delivery','SYN-order'),range(12)))
        self.assertEqual(results.count('claimed-delivery'),1)
        self.assertEqual(self.operation('finish_delivery','SYN-order','confirmed-delivered',False),'hold-unverified')
        self.assertEqual(self.operation('finish_delivery','SYN-order','confirmed-delivered',True),'recorded')
        self.assertEqual(self.operation('begin_delivery','SYN-order'),'hold-existing-delivery')
    def test_unknown_delivery_never_automatically_retries(self):
        self.worker(self.e)
        self.operation('begin_delivery','SYN-order')
        self.assertEqual(self.operation('finish_delivery','SYN-order','unknown',False),'recorded')
        self.assertEqual(self.operation('begin_delivery','SYN-order'),'hold-existing-delivery')
        self.assertEqual(self.operation('finish_delivery','SYN-order','confirmed-delivered',True),'hold-existing-delivery')
        self.assertEqual(self.db.execute('SELECT state FROM commercial_fixture.outbox').fetchone()[0],'review')
    def test_browser_cannot_reserve_or_claim_delivery(self):
        self.seed_reservation()
        with connect() as db:
            db.execute('SET ROLE commercial_fixture_browser')
            with self.assertRaises(psycopg.errors.InsufficientPrivilege): db.execute("SELECT commercial_fixture.reserve_checkout('SYN-new',100)")
            with self.assertRaises(psycopg.errors.InsufficientPrivilege): db.execute("SELECT commercial_fixture.begin_delivery('SYN-order')")

    def test_earlier_provider_expiry_and_paid_session_not_reused(self):
        self.seed_reservation()
        self.operation('reserve_checkout','SYN-new',100)
        self.assertEqual(self.operation('bind_checkout','SYN-new','SYN-newsession','SYN-idem',True,800,101),'bound')
        self.assertEqual(self.operation('reserve_checkout','SYN-new',800),'reconcile-existing-attempt')
        self.assertEqual(self.worker(self.new_event()),'claimed')
        self.assertEqual(self.operation('reserve_checkout','SYN-new',200),'reconcile-existing-attempt')
        self.assertEqual(self.operation('bind_checkout','SYN-new','SYN-newsession','SYN-idem',True,800,200),'reconcile-existing-attempt')

    def financial(self,revision=1,refund=0,dispute='none',verified=True,sid='SYN-session',customer='SYN-customer'):
        return self.operation('reconcile_financial','SYN-order',sid,customer,revision,refund,dispute,verified)
    def test_financial_refund_blocks_pending_delivery(self):
        self.worker(self.e)
        self.assertEqual(self.financial(refund=1000),'review-recorded')
        self.assertEqual(self.operation('begin_delivery','SYN-order'),'hold-financial-review')
        self.assertEqual(self.db.execute('SELECT state FROM commercial_fixture.outbox').fetchone()[0],'review')
        self.assertEqual(self.db.execute('SELECT state FROM commercial_fixture.orders').fetchone()[0],'paid')
    def test_financial_mismatch_and_unpaid_rejected(self):
        self.assertEqual(self.financial(refund=100),'hold-order-mismatch')
        self.worker(self.e)
        for args in [dict(refund=5400),dict(sid='SYN-wrong'),dict(customer='SYN-wrong')]:
            self.assertEqual(self.financial(**args),'hold-order-mismatch')
        self.assertEqual(self.financial(refund=-1),'hold-invalid')
        self.assertEqual(self.financial(verified=False),'hold-invalid')
        self.assertEqual(self.count('financial_review'),0)
    def test_financial_replay_conflict_and_regression(self):
        self.worker(self.e)
        self.assertEqual(self.financial(revision=2,refund=1000),'review-recorded')
        self.assertEqual(self.financial(revision=2,refund=1000),'duplicate-snapshot')
        self.assertEqual(self.financial(revision=2,refund=1001),'hold-conflict')
        self.assertEqual(self.financial(revision=1,refund=1000),'hold-stale')
        self.assertEqual(self.financial(revision=3,refund=999),'hold-refund-regression')
        self.assertEqual(self.financial(revision=3,refund=5399),'review-recorded')
    def test_dispute_resolution_never_auto_releases_review(self):
        self.worker(self.e)
        self.assertEqual(self.financial(dispute='open'),'review-recorded')
        self.assertEqual(self.financial(revision=2,dispute='won'),'review-recorded')
        self.assertEqual(self.financial(revision=3,dispute='none'),'review-recorded')
        self.assertEqual(self.operation('begin_delivery','SYN-order'),'hold-financial-review')
    def test_dispute_interrupts_claim_without_blind_resend(self):
        self.worker(self.e)
        self.assertEqual(self.operation('begin_delivery','SYN-order'),'claimed-delivery')
        self.assertEqual(self.financial(dispute='open'),'review-recorded')
        self.assertEqual(self.operation('finish_delivery','SYN-order','confirmed-delivered',True),'hold-existing-delivery')
        self.assertEqual(self.operation('begin_delivery','SYN-order'),'hold-financial-review')
    def test_already_delivered_preserved_with_financial_review(self):
        self.worker(self.e)
        self.operation('begin_delivery','SYN-order')
        self.operation('finish_delivery','SYN-order','confirmed-delivered',True)
        self.assertEqual(self.financial(refund=5399),'review-recorded')
        self.assertEqual(self.db.execute('SELECT state FROM commercial_fixture.outbox').fetchone()[0],'delivered')
    def test_clean_snapshot_no_hold_and_browser_denied(self):
        self.worker(self.e)
        self.assertEqual(self.financial(),'no-financial-change')
        self.assertEqual(self.count('financial_review'),1)
        self.assertFalse(self.db.execute('SELECT review_required FROM commercial_fixture.financial_review').fetchone()[0])
        with connect() as db:
            db.execute('SET ROLE commercial_fixture_browser')
            with self.assertRaises(psycopg.errors.InsufficientPrivilege):
                db.execute("SELECT commercial_fixture.reconcile_financial('SYN-order','SYN-session','SYN-customer',1,0,'open',true)")
        self.assertEqual(self.operation('begin_delivery','SYN-order'),'claimed-delivery')

    def test_clean_snapshot_preserves_revision_watermark(self):
        self.worker(self.e)
        self.assertEqual(self.financial(revision=3),'no-financial-change')
        self.assertEqual(self.financial(revision=2,refund=100),'hold-stale')
        self.assertEqual(self.financial(revision=3,dispute='open'),'hold-conflict')
        self.assertEqual(self.financial(revision=4),'no-financial-change')
        self.assertEqual(self.financial(revision=5,dispute='open'),'review-recorded')
        self.assertEqual(self.financial(revision=6),'review-recorded')
        self.assertEqual(self.operation('begin_delivery','SYN-order'),'hold-financial-review')

if __name__=='__main__': unittest.main(verbosity=2)
