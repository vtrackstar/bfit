"""Synthetic grandfathering and as-of roster reporting; not billing or contract execution."""
from contextlib import closing
from datetime import date
import sqlite3
import json
from .core import ROOT
from .portfolio import inventory
from .pricing import integer

def iso(value):
    if not isinstance(value,str) or date.fromisoformat(value).isoformat()!=value:
        raise ValueError("expected ISO date")
    return value

def database():
    db=sqlite3.connect(":memory:")
    db.row_factory=sqlite3.Row
    db.executescript((ROOT/"technical/sql/005_grandfathering.sql").read_text())
    return db

def add_version(db,key,version,effective_date,cents,*,fictional_scenario=False):
    inv=inventory()
    if fictional_scenario is not True or key not in inv or not isinstance(version,str) or not version.strip() or not integer(cents,1):
        raise ValueError("synthetic scenario and known service required")
    db.execute("INSERT INTO price_versions VALUES (?,?,?,?,?,?)",
               (key,version,iso(effective_date),cents,"USD",inv[key]["billing"]))

def current_price(db,key,as_of):
    row=db.execute("SELECT * FROM price_versions WHERE service_key=? AND effective_date<=? ORDER BY effective_date DESC LIMIT 1",(key,iso(as_of))).fetchone()
    return dict(row) if row else None

def new_subscription(db,sub_id,key,joined_date,*,fictional_scenario=False):
    if fictional_scenario is not True:
        raise ValueError("synthetic scenario required")
    p=current_price(db,key,joined_date)
    if p is None or p["billing"]!="monthly":
        raise ValueError("missing recurring price")
    db.execute("INSERT INTO subscription_locks VALUES (?,?,?,?)",(sub_id,key,p["version"],joined_date))

def accept_quote(db,quote_id,key,accepted_date,*,fictional_scenario=False):
    if fictional_scenario is not True:
        raise ValueError("synthetic scenario required")
    p=current_price(db,key,accepted_date)
    if p is None or p["billing"]!="one_time":
        raise ValueError("missing one-time price")
    db.execute("INSERT INTO accepted_quotes VALUES (?,?,?,?)",(quote_id,key,p["version"],accepted_date))

def recurring_report(db,as_of):
    as_of=iso(as_of)
    rows=[dict(r) for r in db.execute("SELECT * FROM locked_subscription_prices WHERE joined_date<=? AND (ended_date IS NULL OR ended_date>?) ORDER BY service_key,version,subscription_id",(as_of,as_of))]
    by={}
    for r in rows:
        now=current_price(db,r["service_key"],as_of)
        bucket=by.setdefault(r["service_key"],dict(active_clients=0,locked_list_mrr_cents=0,current_list_equivalent_cents=0,protected_lower_rate_clients=0,price_cohorts={}))
        bucket["active_clients"]+=1
        bucket["locked_list_mrr_cents"]+=r["cents"]
        bucket["current_list_equivalent_cents"]+=now["cents"]
        bucket["protected_lower_rate_clients"]+=int(r["cents"]<now["cents"])
        cohort=bucket["price_cohorts"].setdefault(r["version"],dict(clients=0,cents_per_month=r["cents"]))
        cohort["clients"]+=1
    return dict(environment="synthetic",as_of=as_of,services=by,active_clients=len(rows),
                locked_list_mrr_cents=sum(r["cents"] for r in rows),
                actual_billing_mrr=None,auto_price_change=False)

def transition_review(db,sub_id,event,as_of):
    """Read-only decision aid. No changes, no automatic repricing, no new entitlement."""
    iso(as_of)
    row=db.execute("SELECT * FROM locked_subscription_prices WHERE subscription_id=?",(sub_id,)).fetchone()
    out=dict(environment="synthetic",auto_price_change=False,auto_transition=False,charge_enabled=False,proposed_cents=None)
    if row is None or row["joined_date"]>as_of:
        return out|{"status":"hold_unknown_subscription"}
    active=row["ended_date"] is None or row["ended_date"]>as_of
    if event=="same_tier_continuation" and active:
        return out|{"status":"retain_locked_rate","proposed_cents":row["cents"]}
    return out|{"status":"owner_review_required","reason":"edge case or contract change; existing agreement remains authoritative"}

def demo():
    with closing(database()) as db:
        for key,v1,v2 in [("coaching:S10",19900,21900),("coaching:S11",49900,54900),("program:mobility",3999,4499)]:
            add_version(db,key,"v1","2026-01-01",v1,fictional_scenario=True)
            add_version(db,key,"v2","2026-06-01",v2,fictional_scenario=True)
        for i in range(15):
            new_subscription(db,f"SYN-P-{i}","coaching:S10","2026-05-01",fictional_scenario=True)
        for i in range(8):
            new_subscription(db,f"SYN-E-{i}","coaching:S11","2026-05-01",fictional_scenario=True)
        before=recurring_report(db,"2026-05-31")
        for i in range(5):
            new_subscription(db,f"SYN-P-new-{i}","coaching:S10","2026-06-01",fictional_scenario=True)
        for i in range(2):
            new_subscription(db,f"SYN-E-new-{i}","coaching:S11","2026-06-01",fictional_scenario=True)
        accept_quote(db,"SYN-Q-old","program:mobility","2026-05-20",fictional_scenario=True)
        after=recurring_report(db,"2026-06-30")
        return dict(environment="synthetic",before=before,after=after,quote=dict(db.execute("SELECT * FROM locked_quote_prices").fetchone()),
                    continuation=transition_review(db,"SYN-P-0","same_tier_continuation","2026-06-30"),
                    tier_change=transition_review(db,"SYN-P-0","upgrade","2026-06-30"))

if __name__=="__main__":
    print(json.dumps(demo(),indent=2))
