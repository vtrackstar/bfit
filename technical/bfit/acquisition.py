"""Synthetic, descriptive acquisition cohorts and demand spike alerts; never tracks users."""
from contextlib import closing
from datetime import date,timedelta
from statistics import median
import json
import sqlite3
from .core import ROOT
from .pricing import integer

def iso(s):
    if not isinstance(s,str) or date.fromisoformat(s).isoformat()!=s:
        raise ValueError("expected ISO date")
    return s

def database():
    db=sqlite3.connect(":memory:")
    db.row_factory=sqlite3.Row
    db.executescript((ROOT/"technical/sql/007_acquisition.sql").read_text())
    return db

def report(db,start,end,as_of,*,complete=False):
    """Half-open qualification cohort; 30-day acquisition, 90-day repeat window.
    Complete means upstream fictional deduplication, payment reconciliation and capture
    are verified. It is not actual verification. Refund values are as-of snapshots.
    """
    start,end,as_of=map(iso,(start,end,as_of))
    if not start<end or as_of<end:
        raise ValueError("invalid cohort range")
    out=dict(environment="synthetic",cohort_start=start,cohort_end=end,as_of=as_of,
             status="hold_incomplete_data",channels=[],campaigns=[],resources=[],
             auto_marketing_action=False,auto_price_change=False)
    if complete is not True:
        return out
    if date.fromisoformat(as_of)<date.fromisoformat(end)+timedelta(days=29):
        return out|{"status":"hold_immature_acquisition_cohort"}
    # First captured order regardless of refund; refunded customers still count as acquired.
    # Exclude pre-qualification existing buyers from new acquisition denominator.
    query="""WITH first_paid AS (
     SELECT o.*,ROW_NUMBER() OVER(PARTITION BY prospect_id ORDER BY day,order_id) rn
     FROM paid_orders o WHERE day<=?
    ), cohort AS (
     SELECT p.*,f.day first_day,f.order_id first_order
     FROM attributed_prospects p LEFT JOIN first_paid f ON p.prospect_id=f.prospect_id AND f.rn=1
     WHERE p.qualified_day>=? AND p.qualified_day<? AND (f.day IS NULL OR f.day>=p.qualified_day)
    ), outcomes AS (
     SELECT c.*,
      CASE WHEN first_day<=date(qualified_day,'+30 days') THEN 1 ELSE 0 END acquired,
      CASE WHEN first_day<=date(qualified_day,'+30 days') AND date(first_day,'+90 days')<=? THEN 1 ELSE 0 END mature_repeat,
      CASE WHEN first_day<=date(qualified_day,'+30 days') AND date(first_day,'+90 days')<=?
        AND EXISTS(SELECT 1 FROM paid_orders o WHERE o.prospect_id=c.prospect_id AND o.order_id<>c.first_order
         AND o.day BETWEEN c.first_day AND date(c.first_day,'+90 days') AND o.gross_cents>o.refund_cents) THEN 1 ELSE 0 END repeated,
      CASE WHEN first_day<=date(qualified_day,'+30 days') THEN
        (SELECT gross_cents-refund_cents-fee_cents FROM paid_orders WHERE order_id=c.first_order) END first_net_cents
     FROM cohort c
    ) SELECT * FROM outcomes"""
    rows=[dict(r) for r in db.execute(query,(as_of,start,end,as_of,as_of))]
    for field,dest in [("channel","channels"),("campaign","campaigns"),("resource","resources")]:
        groups={}
        for r in rows:
            # Scope campaign/resource to source; identical labels across sources stay separate.
            key=(r["channel"],r[field]) if field!="channel" else (r["channel"],)
            g=groups.setdefault(key,dict(channel=r["channel"],label=r[field],qualified=0,acquired=0,
                                         mature_repeat=0,repeated=0,first_order_net_cents=0))
            for k in ("acquired","mature_repeat","repeated"):
                g[k]+=r[k]
            g["qualified"]+=1
            g["first_order_net_cents"]+=r["first_net_cents"] or 0
        for g in groups.values():
            g["conversion"]=g["acquired"]/g["qualified"]
            g["repeat_rate"]=g["repeated"]/g["mature_repeat"] if g["mature_repeat"] else None
            g["cash_cac_cents"]=None;g["content_minutes"]=None;g["cash_cost_cents"]=None
            if field=="channel":
                cost=db.execute("SELECT * FROM cohort_costs WHERE cohort_start=? AND cohort_end=? AND channel=?",(start,end,g["channel"])).fetchone()
                if cost and cost["matched"]==1:
                    g["cash_cost_cents"]=cost["cash_cost_cents"];g["content_minutes"]=cost["content_minutes"]
                    if g["acquired"] and cost["cash_cost_cents"] is not None:
                        g["cash_cac_cents"]=cost["cash_cost_cents"]/g["acquired"]
            out[dest].append(g)
        out[dest].sort(key=lambda x:(x["channel"],x["label"]))
    return out|{"status":"descriptive_owner_review","qualified":len(rows),"acquired":sum(r["acquired"] for r in rows)}

def spike_review(weeks):
    """Eight complete baseline weeks + latest week; signal only, not viral proof."""
    out=dict(auto_price_change=False,auto_marketing_action=False)
    if len(weeks)!=9 or not all(integer(w.get("qualified")) and w.get("complete") is True and w.get("comparable") is True for w in weeks):
        return out|{"status":"hold_insufficient_comparable_history"}
    try:
        dates=[date.fromisoformat(iso(w["start"])) for w in weeks]
    except (ValueError,TypeError,KeyError):
        return out|{"status":"hold_invalid_calendar"}
    if any(d.weekday()!=0 for d in dates) or any(b-a!=timedelta(days=7) for a,b in zip(dates,dates[1:])):
        return out|{"status":"hold_invalid_calendar"}
    baseline=median(w["qualified"] for w in weeks[:-1]);latest=weeks[-1]["qualified"]
    if baseline==0:
        return out|{"status":"hold_unestablished_baseline"}
    flagged=latest>=3*baseline and latest-baseline>=10
    return out|dict(status="source_spike_review" if flagged else "no_spike_signal",
                    baseline_median=baseline,latest=latest,price_gate_requires_review=flagged)

def demo():
    with closing(database()) as db:
        for channel,n,buy,repeat in [("instagram",40,8,3),("tiktok",100,5,1),("referral",20,10,5),("unknown",10,2,0)]:
            for i in range(n):
                p=f"SYN-{channel}-{i}"
                db.execute("INSERT INTO prospects VALUES (?,?)",(p,"2026-05-10"))
                if channel!="unknown":
                    db.execute("INSERT INTO touches VALUES (?,?,?,?,?,?)",(p+"-touch",p,"2026-05-01",channel,"SYN-campaign","SYN-free-guide"))
                if i<buy:
                    db.execute("INSERT INTO paid_orders VALUES (?,?,?,?,?,?,?,?)",(p+"-o1",p+"-pay1",p,"2026-05-12","program:mobility",3999,0,150))
                if i<repeat:
                    db.execute("INSERT INTO paid_orders VALUES (?,?,?,?,?,?,?,?)",(p+"-o2",p+"-pay2",p,"2026-06-12","program:mobility",3999,0,150))
        for ch,cost,mins in [("instagram",4000,180),("tiktok",0,240),("referral",None,None)]:
            db.execute("INSERT INTO cohort_costs VALUES (?,?,?,?,?,?)",("2026-05-01","2026-06-01",ch,cost,mins,1))
        r=report(db,"2026-05-01","2026-06-01","2026-10-01",complete=True)
    weeks=[dict(start=(date(2026,7,13)+timedelta(weeks=i)).isoformat(),qualified=12 if i<8 else 150,complete=True,comparable=True) for i in range(9)]
    return r|{"spike":spike_review(weeks)}

if __name__=="__main__":
    print(json.dumps(demo(),indent=2))
