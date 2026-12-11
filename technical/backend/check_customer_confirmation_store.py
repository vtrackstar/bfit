"""Synthetic local qualification: expiry, restart, revocation, and racing use."""
import sqlite3,tempfile,os
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from .customer_confirmation_store import ConfirmationStore

def main():
    assert os.environ.get("CI")=="true"
    now=[1000]
    binding=dict(sessionRef="a"*64,subject="11111111-1111-4111-8111-111111111111",session="22222222-2222-4222-8222-222222222222",account="33333333-3333-4333-8333-333333333333",operation="initial-link",requestDigest="b"*64)
    with tempfile.TemporaryDirectory(prefix="bfit-ticket-test-") as d:
        path=os.path.join(d,"confirm.sqlite")
        def connect():return sqlite3.connect(path,isolation_level=None)
        db=connect();store=ConfirmationStore(db,clock=lambda:now[0],capacity=3)
        try:store.issue(binding)
        except ValueError:pass
        else:raise AssertionError("implicit confirmation")
        ticket=store.issue(binding,explicit=True)
        assert ticket not in str(db.execute("SELECT * FROM customer_confirmation_v1").fetchall())
        db.close()
        db=connect();store=ConfirmationStore(db,clock=lambda:now[0],capacity=3)
        assert store.consume(ticket,binding) and not store.consume(ticket,binding)
        ticket=store.issue(binding,explicit=True)
        assert not store.consume(ticket,dict(binding,requestDigest="c"*64))
        assert not store.consume(ticket,binding)
        ticket=store.issue(binding,explicit=True,ttl=1)
        now[0]+=1;assert not store.consume(ticket,binding)
        ticket=store.issue(binding,explicit=True)
        store.revoke_session(binding["sessionRef"]);assert not store.consume(ticket,binding)
        ticket=store.issue(binding,explicit=True)
        gate=Barrier(2)
        def race():
            conn=connect()
            try:
                worker=ConfirmationStore(conn,clock=lambda:now[0])
                gate.wait(timeout=5)
                return worker.consume(ticket,binding)
            finally:conn.close()
        with ThreadPoolExecutor(max_workers=2) as pool:
            results=list(pool.map(lambda _:race(),range(2)))
        assert sorted(results)==[False,True]
        tokens=[store.issue(binding,explicit=True,ttl=2) for _ in range(3)]
        try:store.issue(binding,explicit=True)
        except ValueError:pass
        else:raise AssertionError("capacity bypass")
        now[0]+=2
        fresh=store.issue(binding,explicit=True)
        assert all(not store.consume(x,binding) for x in tokens)
        assert store.consume(fresh,binding)
        db.close()
    print("BFIT_DURABLE_CONFIRMATION_PASS; restart=true; concurrent_single_use=true; expiry=true; revocation=true; capacity=true; hosted=false")
if __name__=="__main__":main()
