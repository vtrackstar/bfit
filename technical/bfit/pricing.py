"""Synthetic one-time service pricing review. Never performs a customer or price action."""
from dataclasses import dataclass, asdict
from datetime import date, timedelta
from statistics import median
from math import sqrt
import json
import sqlite3
from contextlib import closing
from .core import ROOT

@dataclass(frozen=True)
class Week:
    start: str
    intents: int | None
    slots: int | None
    complete: bool = True
    comparable: bool = True
    shock: bool = False

@dataclass(frozen=True)
class Cohort:
    price_cents: int
    weeks: int
    opportunities: int
    conversions: int
    unit_cost_cents: int
    comparable: bool = True
    uncensored: bool = True
    mature: bool = True

def integer(v, minimum=0):
    return type(v) is int and v>=minimum

def persistence(weeks, *, clean_weeks_since_price_change=8):
    """Input must be 20 consecutive, completed calendar weeks for one price/scope."""
    def out(status, **kw):
        return dict(status=status,auto_price_change=False,**kw)
    if not integer(clean_weeks_since_price_change) or clean_weeks_since_price_change<8:
        return out("hold_price_change_cooldown")
    if len(weeks)!=20:
        return out("hold_insufficient_history")
    try:
        dates=[date.fromisoformat(w.start) for w in weeks]
    except (ValueError,TypeError):
        return out("hold_invalid_calendar")
    if any(d.weekday()!=0 for d in dates) or any(b-a!=timedelta(days=7) for a,b in zip(dates,dates[1:])):
        return out("hold_invalid_calendar")
    if any(w.complete is not True for w in weeks):
        return out("hold_incomplete_weeks")
    def clean(w):
        return w.comparable is True and w.shock is False and integer(w.intents) and integer(w.slots,1)
    baseline,recent=weeks[:12],weeks[12:]
    if not all(clean(w) for w in baseline):
        return out("hold_baseline_not_comparable")
    if not all(clean(w) for w in recent[-2:]):
        return out("hold_shock_or_data_cooldown")
    normal=[w for w in recent if clean(w)]
    if len(normal)<6:
        return out("hold_insufficient_normal_weeks")
    base_demand=median(w.intents for w in baseline)
    recent_demand=median(w.intents for w in normal)
    base_slots=median(w.slots for w in baseline)
    recent_slots=median(w.slots for w in normal)
    pressure=sum(w.slots>=base_slots and w.intents*10>=w.slots*11 for w in normal)
    stats=dict(pressure_weeks=pressure,normal_weeks=len(normal),baseline_demand=base_demand,
               recent_demand=recent_demand,baseline_slots=base_slots,recent_slots=recent_slots)
    if base_demand<=0:
        return out("hold_unestablished_baseline",**stats)
    if recent_slots<base_slots or sum(w.slots>=base_slots for w in normal)<6:
        return out("hold_capacity_decline_review",**stats)
    if pressure<6 or recent_demand*100<base_demand*115:
        return out("hold_no_sustained_pressure",**stats)
    return out("eligible_to_review_price_evidence",**stats)

def wilson(successes,n):
    if not integer(n,1) or not integer(successes) or successes>n:
        raise ValueError("invalid binomial count")
    p=successes/n;z=1.959963984540054
    den=1+z*z/n
    center=(p+z*z/(2*n))/den
    margin=z*sqrt(p*(1-p)/n+z*z/(4*n*n))/den
    return max(0,center-margin),min(1,center+margin)

def cohort_valid(c):
    return (integer(c.price_cents,1) and integer(c.weeks,4) and integer(c.opportunities,100)
            and integer(c.conversions) and c.conversions<=c.opportunities
            and integer(c.unit_cost_cents) and c.comparable is True and c.uncensored is True and c.mature is True)

def evaluate(weeks, baseline, candidates, *, normal_weekly_opportunities, sellable_slots,
             quality_verified=False, cost_verified=False, evidence_matched=False,
             clean_weeks_since_price_change=8):
    """Compare only fictional matched one-time cohorts. Independent verification is external."""
    gate=persistence(weeks,clean_weeks_since_price_change=clean_weeks_since_price_change)
    result=dict(environment="synthetic",demand_gate=gate,status=gate["status"],recommendation=None,
                candidates=[],auto_price_change=False,auto_trial=False)
    if gate["status"]!="eligible_to_review_price_evidence":
        return result
    if not all(v is True for v in (quality_verified,cost_verified,evidence_matched)):
        return result|{"status":"hold_unverified_quality_cost_or_comparability"}
    if not integer(normal_weekly_opportunities,1) or not integer(sellable_slots,1):
        return result|{"status":"hold_missing_capacity_or_exposure"}
    if not cohort_valid(baseline):
        return result|{"status":"hold_invalid_baseline_cohort"}
    if baseline.conversions==0:
        return result|{"status":"hold_no_baseline_conversion"}
    if len({c.price_cents for c in candidates})!=len(candidates):
        return result|{"status":"hold_duplicate_candidate_price"}
    rate=baseline.conversions/baseline.opportunities
    base_margin=baseline.price_cents-baseline.unit_cost_cents
    if base_margin<=0:
        return result|{"status":"hold_unit_economics_review"}
    base_expected=min(sellable_slots,normal_weekly_opportunities*rate)*base_margin
    result["current_expected_weekly_contribution_cents"]=round(base_expected)
    for c in candidates:
        row=dict(price_cents=c.price_cents,eligible=False)
        if not cohort_valid(c):
            row["reason"]="invalid_or_censored_cohort"
        elif not baseline.price_cents<c.price_cents or c.price_cents*100>baseline.price_cents*115:
            row["reason"]="outside_provisional_increase_limit"
        else:
            p=c.conversions/c.opportunities
            lo,hi=wilson(c.conversions,c.opportunities)
            lower,expected,upper=[normal_weekly_opportunities*v for v in (lo,p,hi)]
            margin=c.price_cents-c.unit_cost_cents
            conservative=min(sellable_slots,lower)*margin
            expected_contribution=min(sellable_slots,expected)*margin
            row.update(conversion=p,conversion_interval=[lo,hi],weekly_demand=[lower,expected,upper],
                       unit_contribution_cents=margin,conservative_weekly_contribution_cents=round(conservative),
                       expected_weekly_contribution_cents=round(expected_contribution))
            if margin<=0: row["reason"]="nonpositive_unit_contribution"
            elif p<rate*0.5: row["reason"]="relative_conversion_floor"
            elif upper>sellable_slots: row["reason"]="capacity_risk"
            elif conservative<=base_expected: row["reason"]="insufficient_conservative_gain"
            else: row.update(eligible=True,reason="candidate_for_owner_review")
        result["candidates"].append(row)
    eligible=[r for r in result["candidates"] if r["eligible"]]
    if eligible:
        best=max(eligible,key=lambda r:(r["conservative_weekly_contribution_cents"],-r["price_cents"]))
        result.update(status="owner_review_best_tested_candidate",recommendation=best)
    else:
        result["status"]="hold_no_qualifying_tested_price"
    return result

def demo():
    start=date(2026,7,13)
    # 12 normal weeks, 8 sustained or one isolated viral week; same synthetic product and price.
    def weeks(viral):
        return [Week((start+timedelta(weeks=i)).isoformat(),
                     12 if i<12 else (300 if viral and i==15 else 12 if viral else 26),
                     20,shock=viral and i==15) for i in range(20)]
    base=Cohort(3999,10,1000,300,2500)
    trials=[Cohort(4499,10,1000,230,2500),Cohort(4590,10,1000,170,2500)]
    # SQL stores synthetic aggregates; reporting view exposes rates and contribution.
    with closing(sqlite3.connect(":memory:")) as db:
        db.row_factory=sqlite3.Row
        db.executescript((ROOT/"technical/sql/003_pricing.sql").read_text())
        db.executemany("INSERT INTO synthetic_demand_weeks VALUES (?,?,?,?,?,?,?,?,?)",
            [("SYN-S13","v1",3999,w.start,w.intents,w.slots,w.complete,w.comparable,w.shock) for w in weeks(False)])
        db.executemany("INSERT INTO synthetic_price_cohorts VALUES (?,?,?,?,?,?,?,?,?,?,?)",
            [("SYN-S13","v1",c.price_cents,f"SYN-{i}",c.weeks,c.opportunities,c.conversions,c.unit_cost_cents,c.comparable,c.uncensored,c.mature)
             for i,c in enumerate([base]+trials)])
        rates=[dict(r) for r in db.execute("SELECT * FROM synthetic_price_rates ORDER BY price_cents")]
    args=dict(normal_weekly_opportunities=100,sellable_slots=20,quality_verified=True,cost_verified=True,evidence_matched=True)
    return dict(environment="synthetic",rates=rates,viral=evaluate(weeks(True),base,trials,**args),
                sustained=evaluate(weeks(False),base,trials,**args))

if __name__=="__main__":
    print(json.dumps(demo(),indent=2))
