import unittest
import tempfile
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from commercial_outbox_fixture import connect,claim,uncertain_delivery

class OutboxTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.path=Path(self.tmp.name)/'fixture.sqlite'
        self.db=connect(self.path)
        self.db.execute("INSERT INTO orders VALUES (?,?,?,?,?,?,?,?,?,?)",('SYN-order','SYN-session','SYN-account','SYN-customer','SYN-price','foundation','v1',5399,'general','accepted'))
        self.e=dict(event_id='SYN-event',order_id='SYN-order',session_id='SYN-session',account_id='SYN-account',customer_id='SYN-customer',price_id='SYN-price',offer_id='foundation',version='v1',amount=5399,verified=True,status='complete',payment_status='paid',currency='usd',mode='payment',quantity=1,payment_link=None)
    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()
    def count(self,table):
        return self.db.execute('SELECT count(*) FROM '+table).fetchone()[0]
    def test_atomic_claim(self):
        self.assertEqual(claim(self.db,self.e),'claimed')
        self.assertEqual(self.count('events'),1)
        self.assertEqual(self.count('outbox'),1)
        self.assertEqual(self.db.execute('SELECT state FROM orders').fetchone()[0],'paid')
    def test_exact_replay(self):
        claim(self.db,self.e)
        self.assertEqual(claim(self.db,self.e),'duplicate-event')
        self.assertEqual(claim(self.db,dict(self.e,event_id='SYN-event2')),'duplicate-order')
        self.assertEqual(self.count('outbox'),1)
    def test_conflicting_event_id(self):
        claim(self.db,self.e)
        self.assertEqual(claim(self.db,dict(self.e,amount=5999)),'hold-event-conflict')
    def test_mismatch(self):
        for k,v in [('session_id','SYN-other'),('account_id','SYN-other'),('customer_id','SYN-other'),('price_id','SYN-other'),('offer_id','speed'),('version','v2'),('amount',5999)]:
            self.assertEqual(claim(self.db,dict(self.e,**{k:v})),'hold-order-mismatch')
        self.assertEqual(self.count('outbox'),0)
    def test_unverified(self):
        for k,v in [('verified',False),('payment_status','unpaid'),('mode','subscription'),('currency','eur'),('quantity',True),('quantity',2),('payment_link','plink_x')]:
            self.assertEqual(claim(self.db,dict(self.e,**{k:v})),'hold-unverified')
    def test_canceled(self):
        self.db.execute("UPDATE orders SET state='canceled'")
        self.assertEqual(claim(self.db,self.e),'hold-order-state')
    def test_rollback_and_retry(self):
        with self.assertRaises(RuntimeError): claim(self.db,self.e,fail_after_event=True)
        self.assertEqual(self.count('events'),0)
        self.assertEqual(self.count('outbox'),0)
        self.assertEqual(self.db.execute('SELECT state FROM orders').fetchone()[0],'accepted')
        self.assertEqual(claim(self.db,self.e),'claimed')
    def test_concurrent_events(self):
        def worker(i):
            d=connect(self.path)
            try: return claim(d,dict(self.e,event_id='SYN-event'+str(i)))
            finally: d.close()
        with ThreadPoolExecutor(max_workers=6) as pool:
            result=list(pool.map(worker,range(12)))
        self.assertEqual(result.count('claimed'),1)
        self.assertEqual(result.count('duplicate-order'),11)
        self.assertEqual(self.count('outbox'),1)
    def test_uncertain_send_manual_review(self):
        claim(self.db,self.e)
        self.assertTrue(uncertain_delivery(self.db,'SYN-order'))
        self.assertFalse(uncertain_delivery(self.db,'SYN-order'))
        self.assertEqual(self.db.execute('SELECT state FROM outbox').fetchone()[0],'review')
        self.assertEqual(claim(self.db,self.e),'duplicate-event')
    def test_nonfixture_refused(self):
        self.assertEqual(claim(self.db,dict(self.e,event_id='evt_live_real')),'hold-invalid')

if __name__=='__main__': unittest.main(verbosity=2)
