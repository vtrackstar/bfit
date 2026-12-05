"""Measure disposable PostgreSQL snapshots, not human coaching capacity."""
import json
from time import perf_counter
from concurrent.futures import ThreadPoolExecutor
from statistics import median
from .store import connect,ingest,summarize
from .contracts import fixture,manifest
SCENARIOS=((10,25),(25,100),(50,250),(100,1000),(500,5000))
def batch(revision,clients,orders):
    b=fixture(revision);d=b["records"]
    d["orders"] += [dict(order_id=f"SYN-order-{i}",service_key="program:mobility",payment_ref=f"SYN-pay-order-{i}",gross_cents=3999,refund_cents=0,fee_cents=150) for i in range(orders-2)]
    d["subscriptions"] += [dict(subscription_id=f"SYN-client-{i}",service_key="coaching:S10",locked_monthly_cents=19900,status="active") for i in range(clients-1)]
    d["invoices"] += [dict(invoice_id=f"SYN-invoice-{i}",subscription_id=f"SYN-client-{i}",payment_ref=f"SYN-pay-invoice-{i}",gross_cents=19900,refund_cents=0,fee_cents=600) for i in range(clients-1)]
    d["orders"][0]["fee_cents"]=150
    b["manifest"]=manifest(d);return b
def read_once(revision):
    start=perf_counter()
    with connect(reader=True) as db:
        s=summarize(db,revision)
    assert s["revision"]==revision
    return (perf_counter()-start)*1000
def run():
    results=[]
    with connect() as db:
        current=summarize(db)
        assert current["revision"]==3,"run after backend suite in fresh fixture DB"
        for revision,(clients,orders) in enumerate(SCENARIOS,4):
            b=batch(revision,clients,orders)
            start=perf_counter();assert ingest(db,b,fictional=True)=="fictional_snapshot_imported"
            elapsed=(perf_counter()-start)*1000;s=summarize(db)
            assert s["manifest"]["counts"]["orders"]==orders and s["manifest"]["counts"]["subscriptions"]==clients
            assert s["locked_list_mrr_cents"]==clients*19900
            with ThreadPoolExecutor(max_workers=5) as ex:
                samples=sorted(ex.map(read_once,[revision]*20))
            size=db.execute("SELECT pg_database_size(current_database()) AS n").fetchone()["n"]
            results.append(dict(clients=clients,one_time_orders=orders,revision=revision,import_ms=round(elapsed,2),
                read_median_ms=round(median(samples),2),read_p95_ms=round(samples[18],2),database_bytes=size,
                read_samples=20,parallel_read_workers=5))
    return dict(environment="synthetic",results=results,production_capacity_verified=False)
if __name__=="__main__":print(json.dumps(run(),indent=2))
