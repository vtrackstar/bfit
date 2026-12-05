"""Disposable, synthetic-only full snapshot importer. No connectors or real records."""
from contextlib import closing
from hashlib import sha256
import json,re,sqlite3
from .core import ROOT
from .pilot import STAGES,SERVICES

ORDER_FIELDS={"order_id","service_id","payment_ref","gross_cents","refund_cents","fee_cents"}
WORK_FIELDS={"order_id","stage","minutes"}
MANIFEST_FIELDS={"orders","work_rows","gross_cents","refund_cents","known_fee_rows","known_fee_cents","logged_minutes"}
def number(v,minimum=0):
    return type(v) is int and minimum<=v<=10**12
def fictional_id(v):
    return isinstance(v,str) and re.fullmatch(r"SYN-[A-Za-z0-9-]{1,64}",v) is not None
def database():
    db=sqlite3.connect(":memory:")
    db.row_factory=sqlite3.Row
    db.executescript((ROOT/"technical/sql/014_ingestion.sql").read_text())
    return db
def totals(orders,work):
    return dict(orders=len(orders),work_rows=len(work),gross_cents=sum(r["gross_cents"] for r in orders),
        refund_cents=sum(r["refund_cents"] for r in orders),known_fee_rows=sum(r["fee_cents"] is not None for r in orders),
        known_fee_cents=sum(r["fee_cents"] for r in orders if r["fee_cents"] is not None),logged_minutes=sum(r["minutes"] for r in work))
def ingest(db,batch,*,fictional=False):
    out={"environment":"synthetic","auto_action":False,"production_enabled":False}
    def hold(code):return out|{"status":code}
    if fictional is not True or not isinstance(batch,dict) or set(batch)!={"environment","schema_version","version","orders","work","manifest"} or batch["environment"]!="synthetic" or batch["schema_version"]!="v1":
        return hold("hold_schema_or_environment")
    ver=batch["version"];orders=batch["orders"];work=batch["work"];manifest=batch["manifest"]
    if not number(ver,1) or not isinstance(orders,list) or not isinstance(work,list) or len(orders)>10000 or len(work)>70000:
        return hold("hold_invalid_or_oversized_batch")
    if not isinstance(manifest,dict) or set(manifest)!=MANIFEST_FIELDS or not all(number(x) for x in manifest.values()):
        return hold("hold_invalid_manifest")
    ids=set();refs=set()
    for r in orders:
        if not isinstance(r,dict) or set(r)!=ORDER_FIELDS or not fictional_id(r["order_id"]) or not fictional_id(r["payment_ref"]) or r["service_id"] not in SERVICES:
            return hold("hold_invalid_order")
        if not number(r["gross_cents"],1) or not number(r["refund_cents"]) or r["refund_cents"]>r["gross_cents"] or (r["fee_cents"] is not None and not number(r["fee_cents"])):
            return hold("hold_invalid_money")
        if r["order_id"] in ids or r["payment_ref"] in refs:return hold("hold_duplicate_identity")
        ids.add(r["order_id"]);refs.add(r["payment_ref"])
    seen=set()
    for r in work:
        if not isinstance(r,dict) or set(r)!=WORK_FIELDS or not fictional_id(r["order_id"]) or r["order_id"] not in ids or r["stage"] not in STAGES or not number(r["minutes"]):
            return hold("hold_invalid_or_orphan_work")
        key=(r["order_id"],r["stage"])
        if key in seen:return hold("hold_duplicate_work")
        seen.add(key)
    if totals(orders,work)!=manifest:return hold("hold_manifest_mismatch")
    # Canonical ordering: reordering rows is not a new batch.
    orders=sorted(orders,key=lambda r:r["order_id"])
    work=sorted(work,key=lambda r:(r["order_id"],r["stage"]))
    digest=sha256(json.dumps(batch|{"orders":orders,"work":work},sort_keys=True,separators=(",",":")).encode()).hexdigest()
    prior=db.execute("SELECT digest FROM import_batches WHERE version=?",(ver,)).fetchone()
    if prior:return out|{"status":"replay_noop" if prior[0]==digest else "hold_conflicting_version","version":ver}
    last=db.execute("SELECT MAX(version) FROM import_batches").fetchone()[0] or 0
    if ver!=last+1:return hold("hold_version_gap")
    # Full snapshots: prior captured orders and payment identity may not disappear or mutate.
    # Refunds can only increase; fee may be filled when unknown, corrections require separate review.
    current={r["order_id"]:r for r in orders}
    for p in db.execute("SELECT * FROM imported_orders WHERE version=?",(last,)):
        r=current.get(p["order_id"])
        if r is None or any(r[k]!=p[k] for k in ("service_id","payment_ref","gross_cents")) or r["refund_cents"]<p["refund_cents"] or (p["fee_cents"] is not None and r["fee_cents"]!=p["fee_cents"]):
            return hold("hold_history_conflict")
    # Do not silently erase or revise a previously observed stage.
    now={(r["order_id"],r["stage"]):r["minutes"] for r in work}
    for p in db.execute("SELECT * FROM imported_work WHERE version=?",(last,)):
        if now.get((p["order_id"],p["stage"]))!=p["minutes"]:return hold("hold_work_history_conflict")
    try:
        with db:
            db.execute("INSERT INTO import_batches VALUES (?,?,?)",(ver,digest,json.dumps(manifest,sort_keys=True)))
            db.executemany("INSERT INTO imported_orders VALUES (?,?,?,?,?,?,?)",[(ver,r["order_id"],r["service_id"],r["payment_ref"],r["gross_cents"],r["refund_cents"],r["fee_cents"]) for r in orders])
            db.executemany("INSERT INTO imported_work VALUES (?,?,?,?)",[(ver,r["order_id"],r["stage"],r["minutes"]) for r in work])
            actual=summary(db,ver)
            if actual["manifest"]!=manifest:raise ValueError("SQL reconciliation mismatch")
    except (sqlite3.IntegrityError,ValueError):
        return hold("hold_transaction_rolled_back")
    return out|{"status":"fictional_snapshot_imported","version":ver,"digest":digest}

def summary(db,version=None):
    if version is None:version=db.execute("SELECT MAX(version) FROM import_batches").fetchone()[0]
    if version is None or not db.execute("SELECT 1 FROM import_batches WHERE version=?",(version,)).fetchone():
        return {"status":"no_snapshot","actual_metrics":None}
    m=dict(db.execute("""SELECT COUNT(*) orders, COALESCE(SUM(gross_cents),0) gross_cents,
        COALESCE(SUM(refund_cents),0) refund_cents, COUNT(fee_cents) known_fee_rows,
        COALESCE(SUM(fee_cents),0) known_fee_cents FROM imported_orders WHERE version=?""",(version,)).fetchone())
    m.update(dict(db.execute("SELECT COUNT(*) work_rows, COALESCE(SUM(minutes),0) logged_minutes FROM imported_work WHERE version=?",(version,)).fetchone()))
    metrics=db.execute("SELECT SUM(net_cents) net, COUNT(CASE WHEN stages IS NULL THEN 1 END) missing_work FROM import_order_metrics WHERE version=?",(version,)).fetchone()
    net=metrics["net"]
    return dict(status="synthetic_snapshot",version=version,manifest=m,
        known_net_cents=net,complete_net_cents=net if m["known_fee_rows"]==m["orders"] else None,
        unknown_fee_orders=m["orders"]-m["known_fee_rows"],orders_without_work=metrics["missing_work"],
        actual_metrics=None)

def fixture(version=1):
    o=[dict(order_id="SYN-a",service_id="S13",payment_ref="SYN-pay-a",gross_cents=3999,refund_cents=0,fee_cents=None),
       dict(order_id="SYN-b",service_id="S14",payment_ref="SYN-pay-b",gross_cents=3999,refund_cents=0,fee_cents=150)]
    w=[dict(order_id="SYN-a",stage="authoring",minutes=25),dict(order_id="SYN-a",stage="review",minutes=0)]
    return dict(environment="synthetic",schema_version="v1",version=version,orders=o,work=w,manifest=totals(o,w))
def demo():
    with closing(database()) as db:
        b=fixture();first=ingest(db,b,fictional=True);replay=ingest(db,b,fictional=True)
        b2=fixture(2);b2["orders"][0]["fee_cents"]=150;b2["manifest"]=totals(b2["orders"],b2["work"])
        second=ingest(db,b2,fictional=True)
        return dict(first=first,replay=replay,second=second,prior=summary(db,1),current=summary(db))
if __name__=="__main__":print(json.dumps(demo(),indent=2))
