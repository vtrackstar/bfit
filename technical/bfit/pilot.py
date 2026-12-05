"""Synthetic first-customer measurement contract. No provider or private workbook access."""
from dataclasses import dataclass
from contextlib import closing
from statistics import median
import sqlite3,json
from .core import ROOT
from .pricing import integer

STAGES=("fit","intake","authoring","review","delivery","correction","followup")
SERVICES=("S13","S14","S15","S16")
@dataclass(frozen=True)
class Order:
    order_id:str
    service_id:str
    quote_cents:int
    gross_cents:int
    refund_cents:int
    fee_cents:int
    payment_ref:str
    delivered:bool
    evidence_verified:bool=False
@dataclass(frozen=True)
class Work:
    order_id:str
    stage:str
    minutes:int # zero requires explicit observation; missing stage is unknown
    verified:bool=False

def report(orders,work,*,fictional=False,nonoverlap_verified=False,observation_window_closed=False):
    out=dict(environment="synthetic",orders=[],services=[],actual_capacity=None,auto_accept=False,auto_price_change=False)
    if fictional is not True or nonoverlap_verified is not True or observation_window_closed is not True:
        return out|{"status":"hold_unverified_measurement_window"}
    ids=set()
    refs=set()
    for o in orders:
        if (not isinstance(o.order_id,str) or not o.order_id.startswith("SYN-") or o.order_id in ids
            or not isinstance(o.payment_ref,str) or not o.payment_ref.startswith("SYN-") or o.payment_ref in refs
            or o.service_id not in SERVICES or o.evidence_verified is not True or type(o.delivered) is not bool
            or not all(integer(v) for v in (o.quote_cents,o.gross_cents,o.refund_cents,o.fee_cents))
            or not o.quote_cents or o.gross_cents!=o.quote_cents or o.refund_cents>o.gross_cents):
            return out|{"status":"hold_unreconciled_or_duplicate_order"}
        ids.add(o.order_id);refs.add(o.payment_ref)
    observed=set()
    for w in work:
        k=(w.order_id,w.stage)
        if w.order_id not in ids or w.stage not in STAGES or k in observed or not integer(w.minutes) or w.verified is not True:
            return out|{"status":"hold_unverified_or_duplicate_work"}
        observed.add(k)
    with closing(sqlite3.connect(":memory:")) as db:
        db.row_factory=sqlite3.Row
        db.executescript((ROOT/"technical/sql/013_pilot.sql").read_text())
        db.executemany("INSERT INTO pilot_orders VALUES (?,?,?,?,?,?,?,?)",[(o.order_id,o.service_id,o.quote_cents,o.gross_cents,o.refund_cents,o.fee_cents,o.payment_ref,int(o.delivered)) for o in orders])
        db.executemany("INSERT INTO stage_observations VALUES (?,?,?)",[(w.order_id,w.stage,w.minutes) for w in work])
        rows=[dict(r) for r in db.execute("SELECT * FROM pilot_order_metrics ORDER BY order_id")]
    for r in rows:
        minutes=r["complete_fulfillment_minutes"]
        r["net_receipts_per_logged_hour_cents"]=r["net_receipts_cents"]*60/minutes if minutes else None
    for service in SERVICES:
        group=[r for r in rows if r["service_id"]==service]
        measured=[r["complete_fulfillment_minutes"] for r in group if r["complete_fulfillment_minutes"] is not None]
        out["services"].append(dict(service_id=service,orders=len(group),complete_observations=len(measured),
            incomplete_observations=len(group)-len(measured),median_complete_minutes=median(measured) if measured else None,
            maximum_complete_minutes=max(measured) if measured else None,net_receipts_cents=sum(r["net_receipts_cents"] for r in group),
            observed_logged_minutes=sum(r["logged_minutes"] for r in group if r["logged_minutes"] is not None) if any(r["logged_minutes"] is not None for r in group) else None,
            capacity_validated=False))
    return out|{"status":"fictional_measurement_review","orders":rows}

def demo():
    orders=[Order("SYN-a","S13",3999,3999,0,150,"SYN-pay-a",True,True),
            Order("SYN-b","S13",3999,3999,0,150,"SYN-pay-b",True,True)]
    work=[Work("SYN-a",s,m,True) for s,m in zip(STAGES,(5,5,20,10,5,0,0))]
    work.append(Work("SYN-b","authoring",25,True))
    return report(orders,work,fictional=True,nonoverlap_verified=True,observation_window_closed=True)

if __name__=="__main__":print(json.dumps(demo(),indent=2))
