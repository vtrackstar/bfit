"""Exact bounded integer optimization for a deliberately restricted synthetic service mix."""
from dataclasses import dataclass
from contextlib import closing
import sqlite3
import json
from .core import ROOT
from .portfolio import inventory,Allocation,capacity_plan
from .pricing import integer

@dataclass(frozen=True)
class Offer:
    key:str
    minutes:int # weekly minutes for a coaching client, or per order/per credit
    demand_limit:int # new coaching starts in week 1, or one-time orders EACH week
    unit_cost_cents:int # monthly per coaching client, or per one-time order (all credits)
    minimum:int=0
    acquisition_cost_cents:int=0 # incremental acquisition per new start/order
    evidence_verified:bool=False

def optimize(offers, *, available_minutes, existing_minutes, obligations_verified=False,
             future_capacity_verified=False, synthetic=False):
    """One steady weekly schedule, all coaching starts week 1, one modeled monthly charge.
    Maximize incremental four-week contribution (not profit), then minimize weekly minutes.
    No price search, no customer action; demand caps, costs and time are explicit inputs.
    """
    out=dict(environment="synthetic",sales_enabled=False,auto_price_change=False,selection=[],
             incremental_gross_cents=None,incremental_contribution_cents=None)
    if synthetic is not True or obligations_verified is not True:
        return out|{"status":"hold_unverified_scenario_or_obligations"}
    if len(available_minutes)!=4 or len(existing_minutes)!=4 or not all(integer(v) for v in (*available_minutes,*existing_minutes)):
        return out|{"status":"hold_invalid_capacity"}
    cap=min(a-e for a,e in zip(available_minutes,existing_minutes))
    if cap<0:
        return out|{"status":"hold_existing_overcapacity"}
    if cap>10080:
        return out|{"status":"hold_invalid_single_owner_capacity"}
    inv=inventory()
    keys=[o.key for o in offers]
    if len(keys)!=len(set(keys)):
        return out|{"status":"hold_duplicate_service"}
    if any(o.key not in inv or not integer(o.minutes,1) or not integer(o.demand_limit) or not integer(o.minimum)
           or o.minimum>o.demand_limit or not integer(o.unit_cost_cents) or not integer(o.acquisition_cost_cents)
           or o.evidence_verified is not True for o in offers):
        return out|{"status":"hold_unknown_workload_cost_or_demand"}
    if any(inv[o.key]["billing"]=="monthly" and o.demand_limit>0 for o in offers) and future_capacity_verified is not True:
        return out|{"status":"hold_future_coaching_capacity"}
    specs=[]
    for o in sorted(offers,key=lambda o:o.key):
        row=inv[o.key]; recurring=row["billing"]=="monthly"
        weight=o.minutes*(row["credits"] or 1)
        quantity=1 if recurring else 4
        gross=row["price_cents"]*quantity
        contribution=(row["price_cents"]-o.unit_cost_cents-o.acquisition_cost_cents)*quantity
        specs.append((o,weight,gross,contribution,recurring))
    if sum(o.minimum*w for o,w,_,_,_ in specs)>cap:
        return out|{"status":"hold_required_minimums_exceed_capacity"}
    # DP state: exact used weekly minutes -> (contribution, selection tuple).
    # Demand cap is truncated by time; deterministic tie-break on ordered count tuple.
    states={0:(0,())}
    for o,w,g,c,rec in specs:
        next_states={}
        for used,(value,counts) in states.items():
            upper=min(o.demand_limit,(cap-used)//w)
            for n in range(o.minimum,upper+1):
                t=used+n*w;proposal=(value+n*c,counts+(n,))
                if t not in next_states or proposal>next_states[t]:
                    next_states[t]=proposal
        states=next_states
    if not states:
        return out|{"status":"hold_no_feasible_mix"}
    used,(value,counts)=max(states.items(),key=lambda item:(item[1][0],-item[0],item[1][1]))
    allocations=[]
    for (o,w,g,c,rec),n in zip(specs,counts):
        row=dict(key=o.key,selected_units=n,demand_limit=o.demand_limit,minimum=o.minimum,
                 weekly_minutes=n*w,four_week_gross_cents=n*g,four_week_contribution_cents=n*c,
                 unit_basis="new_coaching_starts" if rec else "orders_per_week",
                 ongoing_weekly_minutes=n*w if rec else 0)
        out["selection"].append(row)
        allocations.append(Allocation(o.key,(n,0,0,0) if rec else (n,)*4,o.minutes))
    plan=capacity_plan(available_minutes=available_minutes,existing_minutes=existing_minutes,
                       allocations=allocations,obligations_verified=True)
    if plan["status"]!="fits_for_owner_review":
        return out|{"status":"hold_independent_capacity_check"}
    with closing(sqlite3.connect(":memory:")) as db:
        db.row_factory=sqlite3.Row
        db.executescript((ROOT/"technical/sql/006_optimizer.sql").read_text())
        db.executemany("INSERT INTO mix_results VALUES (?,?,?,?,?,?,?)",[(r["key"],r["selected_units"],r["weekly_minutes"],
            r["four_week_gross_cents"],r["four_week_contribution_cents"],r["ongoing_weekly_minutes"],r["unit_basis"]) for r in out["selection"]])
        totals=dict(db.execute("SELECT * FROM mix_totals").fetchone())
    if totals["incremental_contribution_cents"]!=value or totals["weekly_minutes"]!=used:
        return out|{"status":"hold_aggregation_mismatch"}
    out.update(totals,status="best_modeled_mix_for_owner_review",weekly_budget_minutes=cap,
               unused_weekly_minutes=cap-used,capacity_plan=plan)
    return out

def demo():
    # All amounts hypothetical; existing clients retain their rates. No price changes.
    offers=[Offer("coaching:S10",35,3,13000,evidence_verified=True),
            Offer("coaching:S11",65,2,30000,evidence_verified=True),
            Offer("program:mobility",45,12,2500,evidence_verified=True),
            Offer("video:video-exercise-3",20,4,5000,evidence_verified=True)]
    return optimize(offers,available_minutes=[1860]*4,existing_minutes=[1045]*4,
                    obligations_verified=True,future_capacity_verified=True,synthetic=True)

if __name__=="__main__":
    print(json.dumps(demo(),indent=2))
