"""Synthetic all-service capacity allocation and recurring price review. No live actions."""
from dataclasses import dataclass, asdict
from contextlib import closing
from math import ceil
import json
import sqlite3
from .core import database,load_catalog,ROOT
from .pricing import integer,persistence,wilson,evaluate,Cohort

def inventory():
    """Catalog keys are canonical; service IDs not invented. Coaching terms are documented planning snapshots."""
    with closing(database()) as db:
        load_catalog(db)
        rows=[dict(r) for r in db.execute("SELECT family,product_key,service_id,price_cents,weeks,credits,source_status FROM catalog ORDER BY family,product_key")]
    for r in rows:
        r["billing"]="one_time"
        r["key"]=r["family"]+":"+r["product_key"]
    # Technical planning snapshot only; the private workbook remains authoritative.
    cfg=json.loads((ROOT/"technical/config/coaching-planning.json").read_text())
    if cfg["currency"]!="USD":raise ValueError("unsupported planning currency")
    for tier in cfg["tiers"]:
        sid=tier["service_id"];price=tier["price_cents"]
        if not isinstance(sid,str) or not sid.startswith("S") or not integer(price,1) or not isinstance(tier["product_key"],str) or not tier["product_key"]:
            raise ValueError("invalid coaching planning tier")
        rows.append(dict(key="coaching:"+sid,family="coaching",product_key=tier["product_key"],service_id=sid,
            price_cents=price,weeks=None,credits=None,billing="monthly",source_status=cfg["status"],source_version=cfg["version"]))
    if len({r["key"] for r in rows})!=len(rows):raise ValueError("duplicate catalog key")
    for r in rows:
        r["sales_enabled"]=False
    return {r["key"]:r for r in rows}

@dataclass(frozen=True)
class Allocation:
    key:str
    units:tuple # four week allocations of new orders or new coaching starts
    minutes_per_unit:int # one program order, one video credit, or one coaching client per week

def capacity_plan(*, available_minutes, existing_minutes, allocations, obligations_verified=False):
    """Four weeks of time remaining after admin/buffer; existing obligations supplied separately.
    New coaching starts persist in all subsequent weeks with no assumed churn.
    Video pack credits all reserved at purchase. No guarantee of daily deadlines or future capacity.
    """
    out=dict(environment="synthetic",sales_enabled=False,auto_price_change=False,allocations={},weeks=[])
    if obligations_verified is not True:
        return out|{"status":"hold_unverified_existing_obligations"}
    if len(available_minutes)!=4 or len(existing_minutes)!=4 or not all(integer(v) for v in (*available_minutes,*existing_minutes)):
        return out|{"status":"hold_invalid_capacity"}
    inv=inventory()
    keys=[a.key for a in allocations]
    if len(set(keys))!=len(keys):
        return out|{"status":"hold_duplicate_allocation"}
    if any(a.key not in inv or not integer(a.minutes_per_unit,1) or len(a.units)!=4 or not all(integer(v) for v in a.units) for a in allocations):
        return out|{"status":"hold_unknown_service_or_workload"}
    with closing(sqlite3.connect(":memory:")) as db:
        db.row_factory=sqlite3.Row
        db.executescript((ROOT/"technical/sql/004_portfolio.sql").read_text())
        db.executemany("INSERT INTO capacity_weeks VALUES (?,?,?)",[(i+1,c,e) for i,(c,e) in enumerate(zip(available_minutes,existing_minutes))])
        for a in allocations:
            r=inv[a.key]
            for i,n in enumerate(a.units):
                recurring=r["billing"]=="monthly"
                minutes=(sum(a.units[:i+1]) if recurring else n*(r["credits"] or 1))*a.minutes_per_unit
                db.execute("INSERT INTO capacity_reservations VALUES (?,?,?,?,?)",(a.key,i+1,n,minutes,int(recurring)))
            out["allocations"][a.key]={"weekly_units":list(a.units),"four_week_units":sum(a.units),
                "ongoing_weekly_minutes":sum(a.units)*a.minutes_per_unit if r["billing"]=="monthly" else 0}
        out["weeks"]=[dict(r) for r in db.execute("SELECT * FROM capacity_balance ORDER BY week")]
    fits=all(r["remaining_minutes"]>=0 for r in out["weeks"])
    out["status"]="fits_for_owner_review" if fits else "hold_shared_capacity_exceeded"
    return out

def review_one_time(key,plan,weeks,baseline,candidates,**kwargs):
    """Use only a named allocated service and the minimum weekly slots across all four weeks."""
    inv=inventory()
    if key not in inv or inv[key]["billing"]!="one_time" or plan.get("status")!="fits_for_owner_review" or key not in plan["allocations"]:
        return {"status":"hold_service_or_shared_capacity","recommendation":None,"auto_price_change":False}
    if baseline.price_cents!=inv[key]["price_cents"]:
        return {"status":"hold_catalog_price_mismatch","recommendation":None,"auto_price_change":False}
    slots=min(plan["allocations"][key]["weekly_units"])
    return evaluate(weeks,baseline,candidates,sellable_slots=slots,**kwargs)

@dataclass(frozen=True)
class RecurringCohort:
    acquisition:Cohort # unit cost = monthly direct cost for active client, not acquisition
    renewed_month2:int
    renewed_month3:int
    acquisition_cost_cents:int # one-time cost per new client
    observed_months:int
    renewal_terms_verified:bool=False

def recurring_valid(r):
    from .pricing import cohort_valid
    c=r.acquisition
    return (cohort_valid(c) and integer(r.observed_months,3) and integer(r.renewed_month2)
            and integer(r.renewed_month3) and r.renewed_month3<=r.renewed_month2<=c.conversions
            and c.conversions>=30 and integer(r.acquisition_cost_cents) and r.renewal_terms_verified is True)

def review_recurring(key,plan,weeks,baseline,candidates,*, normal_four_week_opportunities,
                     quality_verified=False,cost_verified=False,evidence_matched=False,
                     future_capacity_verified=False,clean_weeks_since_price_change=8):
    """New-client monthly price only, three-month contribution, no existing-client repricing.
    Full retention reserved in capacity plan; compare descriptive retention and conversion intervals.
    Four-week acquisition opportunities not calendar-month cash timing. No LTV extrapolation.
    """
    out=dict(environment="synthetic",recommendation=None,candidates=[],auto_price_change=False,
             existing_client_price_change=False,auto_trial=False)
    inv=inventory()
    if key not in inv or inv[key]["billing"]!="monthly" or plan.get("status")!="fits_for_owner_review" or key not in plan["allocations"]:
        return out|{"status":"hold_service_or_shared_capacity"}
    gate=persistence(weeks,clean_weeks_since_price_change=clean_weeks_since_price_change)
    out["demand_gate"]=gate
    if gate["status"]!="eligible_to_review_price_evidence":
        return out|{"status":gate["status"]}
    if not all(v is True for v in (quality_verified,cost_verified,evidence_matched,future_capacity_verified)):
        return out|{"status":"hold_unverified_coaching_evidence_or_future_capacity"}
    slots=plan["allocations"][key]["four_week_units"]
    if not integer(normal_four_week_opportunities,1) or not integer(slots,1) or not recurring_valid(baseline):
        return out|{"status":"hold_invalid_coaching_baseline_or_capacity"}
    b=baseline.acquisition
    if b.price_cents!=inv[key]["price_cents"]:
        return out|{"status":"hold_catalog_price_mismatch"}
    base_rate=b.conversions/b.opportunities
    base_m2=baseline.renewed_month2/b.conversions
    base_m3=baseline.renewed_month3/b.conversions
    base_value=(b.price_cents-b.unit_cost_cents)*(1+base_m2+base_m3)-baseline.acquisition_cost_cents
    if base_value<=0:
        return out|{"status":"hold_unit_economics_review"}
    base_expected=min(slots,normal_four_week_opportunities*base_rate)*base_value
    out["current_expected_three_month_contribution_cents"]=round(base_expected)
    for r in candidates:
        c=r.acquisition
        row=dict(price_cents=c.price_cents,eligible=False)
        if not recurring_valid(r):
            row["reason"]="invalid_or_immature_renewal_cohort"
        elif not b.price_cents<c.price_cents or c.price_cents*100>b.price_cents*115:
            row["reason"]="outside_provisional_increase_limit"
        else:
            p=c.conversions/c.opportunities
            lo,hi=wilson(c.conversions,c.opportunities)
            m2=r.renewed_month2/c.conversions;m3=r.renewed_month3/c.conversions
            l2,_=wilson(r.renewed_month2,c.conversions);l3,_=wilson(r.renewed_month3,c.conversions)
            margin=c.price_cents-c.unit_cost_cents
            conservative_value=margin*(1+l2+l3)-r.acquisition_cost_cents
            conservative=min(slots,normal_four_week_opportunities*lo)*conservative_value
            row.update(conversion=p,conversion_interval=[lo,hi],month2_retention=m2,month3_retention=m3,
                       upper_new_clients=normal_four_week_opportunities*hi,
                       conservative_three_month_contribution_cents=round(conservative))
            if margin<=0 or conservative_value<=0: row["reason"]="nonpositive_contribution"
            elif p<base_rate*.5: row["reason"]="relative_conversion_floor"
            elif m2<base_m2*.9 or m3<base_m3*.9: row["reason"]="retention_risk"
            elif ceil(normal_four_week_opportunities*hi)>slots: row["reason"]="shared_capacity_risk"
            elif conservative<=base_expected: row["reason"]="insufficient_conservative_gain"
            else: row.update(eligible=True,reason="candidate_for_owner_review")
        out["candidates"].append(row)
    eligible=[r for r in out["candidates"] if r["eligible"]]
    if eligible:
        out.update(status="owner_review_best_tested_candidate",recommendation=max(eligible,key=lambda r:(r["conservative_three_month_contribution_cents"],-r["price_cents"])))
    else: out["status"]="hold_no_qualifying_tested_price"
    return out

def demo():
    inv=inventory()
    # 31 hours available for service after admin/buffer. 1045 existing weekly coaching minutes.
    a=[Allocation("coaching:S10",(1,1,1,1),35),Allocation("coaching:S11",(1,0,0,0),65),
       Allocation("program:mobility",(8,8,8,8),45),Allocation("video:video-exercise-3",(2,2,2,2),20)]
    fit=capacity_plan(available_minutes=[1860]*4,existing_minutes=[1045]*4,allocations=a,obligations_verified=True)
    excess=capacity_plan(available_minutes=[1860]*4,existing_minutes=[1045]*4,
                         allocations=a+[Allocation("program:conditioning",(10,10,10,10),45)],obligations_verified=True)
    return dict(environment="synthetic",inventory_count=len(inv),families={k:sum(r["family"]==k for r in inv.values()) for k in ("program","video","coaching")},
                fit=fit,overbooked=excess)

if __name__=="__main__":
    print(json.dumps(demo(),indent=2))
