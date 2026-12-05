"""Four-week synthetic capacity stress model. No provider, customer or live data."""
from collections import deque
from dataclasses import dataclass, asdict
from contextlib import closing
import json
from .core import database, load_catalog, ROOT

@dataclass(frozen=True)
class Assumptions:
    weekly_hours: int = 40
    admin_minutes: int = 300
    buffer_minutes: int = 240
    premium_clients: int = 15
    elite_clients: int = 8
    premium_cents: int = 19900
    elite_cents: int = 49900
    premium_base_minutes: int = 25  # excludes included clips
    elite_base_minutes: int = 45
    included_clip_minutes: int = 5
    premium_clips: int = 2  # maximum included weekly clips in source policy
    elite_clips: int = 4
    program_minutes: int = 45  # all fulfillment stages combined
    review_minutes: int = 20
    carry_programs: int = 0
    carry_credits: int = 0
    fee_bps: int = 300  # illustrative, not actual Stripe rates
    fee_fixed_cents: int = 30
    refund_bps: int = 0  # sensitivity only; does not remove workload

    def validate(self):
        for k,v in asdict(self).items():
            if type(v) is not int or v < 0:
                raise ValueError(f"{k} must be a nonnegative integer")
        if not self.weekly_hours or not self.program_minutes or not self.review_minutes:
            raise ValueError("positive hours and service minutes required")
        if self.fee_bps > 10000 or self.refund_bps > 10000:
            raise ValueError("basis points out of range")

def split(total, weeks=4):
    if type(total) is not int or total < 0:
        raise ValueError("demand must be a nonnegative integer")
    return [total//weeks + (i < total%weeks) for i in range(weeks)]

def round_bps(cents, bps):
    return (cents*bps+5000)//10000

def catalog_prices():
    with closing(database()) as conn:
        load_catalog(conn)
        p=conn.execute("SELECT price_cents FROM catalog WHERE family='program' AND product_key='mobility'").fetchone()
        r=conn.execute("SELECT price_cents, credits FROM catalog WHERE family='video' AND product_key='video-exercise-3'").fetchone()
        if p is None or r is None:
            raise ValueError("example product missing; reconcile catalog")
        return p["price_cents"], r["price_cents"], r["credits"]

def simulate(programs, packs, assumptions=Assumptions(), guarded=False, peak=False):
    """Demand is hypothetical. Guarded is a conservative same-week fit illustration,
    not an actual sales rule or approval. All pack credits assumed redeemed immediately.
    Coaching obligations first, then FIFO existing work; jobs are indivisible.
    No actual SLA, taxes, payment reconciliation, refund workflow or new coaching demand.
    """
    a=assumptions
    a.validate()
    pd,rd=split(programs),split(packs)
    if peak:
        pd,rd=[programs,0,0,0],[packs,0,0,0]
    pp,rp,credits=catalog_prices()
    queue=deque([("program",a.program_minutes)]*a.carry_programs + [("review",a.review_minutes)]*a.carry_credits)
    coaching=a.premium_clients*(a.premium_base_minutes+a.premium_clips*a.included_clip_minutes)+a.elite_clients*(a.elite_base_minutes+a.elite_clips*a.included_clip_minutes)
    mrr=a.premium_clients*a.premium_cents+a.elite_clients*a.elite_cents
    capacity=max(0,a.weekly_hours*60-a.admin_minutes-a.buffer_minutes)
    rows=[]
    for i,(p,r) in enumerate(zip(pd,rd),1):
        remaining=max(0,capacity-coaching)
        existing_minutes=sum(m for _,m in queue)
        available=max(0,remaining-existing_minutes)
        ap=ar=0
        # Fixed priority in guard example: programs before packs; pack is all-or-none.
        for _ in range(p):
            if not guarded or available>=a.program_minutes:
                queue.append(("program",a.program_minutes));ap+=1;available-=a.program_minutes
        for _ in range(r):
            if not guarded or available>=credits*a.review_minutes:
                queue.extend([("review",a.review_minutes)]*credits);ar+=1;available-=credits*a.review_minutes
        offered_minutes=sum(m for _,m in queue)
        done_p=done_r=0
        while queue and queue[0][1]<=remaining:
            kind,mins=queue.popleft();remaining-=mins
            if kind=="program": done_p+=1
            else: done_r+=1
        program_gross=ap*pp; review_gross=ar*rp
        coaching_cash=mrr if i==1 else 0
        gross=coaching_cash+program_gross+review_gross
        txn=(a.premium_clients+a.elite_clients if i==1 else 0)+ap+ar
        fees=round_bps(gross,a.fee_bps)+txn*a.fee_fixed_cents
        refunds=round_bps(gross,a.refund_bps)
        rows.append(dict(week=i,program_demand=p,pack_demand=r,accepted_programs=ap,accepted_packs=ar,
            deferred_programs=p-ap,deferred_packs=r-ar,completed_programs=done_p,redeemed_credits=done_r,
            outstanding_programs=sum(k=="program" for k,_ in queue),outstanding_credits=sum(k=="review" for k,_ in queue),
            backlog_minutes=sum(m for _,m in queue),capacity_minutes=capacity,coaching_minutes=coaching,
            coaching_shortfall_minutes=max(0,coaching-capacity),offered_minutes=coaching+offered_minutes,
            worked_minutes=min(coaching,capacity)+max(0,capacity-coaching)-remaining,
            coaching_cash_cents=coaching_cash,program_gross_cents=program_gross,review_gross_cents=review_gross,
            gross_cents=gross,fee_cents=fees,refund_cents=refunds,net_receipts_cents=gross-fees-refunds))
    # SQL aggregates flow metrics by week and reads stock metrics only from final week.
    import sqlite3
    with closing(sqlite3.connect(":memory:")) as conn:
        conn.row_factory=sqlite3.Row
        conn.executescript((ROOT/"technical/sql/002_simulator.sql").read_text())
        keys=list(rows[0])
        conn.executemany("INSERT INTO scenario_weeks("+",".join(keys)+") VALUES ("+",".join("?" for _ in keys)+")",
                         [tuple(row[k] for k in keys) for row in rows])
        summary=dict(conn.execute("SELECT * FROM scenario_summary").fetchone())
    return dict(environment="synthetic",guarded=guarded,peak=peak,assumptions=asdict(a),
                example_program_cents=pp,example_pack_cents=rp,credits_per_pack=credits,
                modeled_mrr_cents=mrr,summary=summary,weeks=rows,checkout_enabled=False)

def stress_report():
    results=[]
    for n in (10,100,1000):
        packs=n//5
        for peak in (False,True):
            for guarded in (False,True):
                r=simulate(n-packs,packs,guarded=guarded,peak=peak)
                results.append(dict(requested_orders=n,guarded=guarded,peak=peak,**r["summary"]))
    return {"environment":"synthetic","assumptions":asdict(Assumptions()),"scenarios":results}

if __name__=="__main__":
    print(json.dumps(stress_report(),indent=2))
