"""Fictional seasonal benchmark and constrained incremental marketing scenarios."""
from dataclasses import dataclass
from statistics import mean
import json
from .pricing import integer

@dataclass(frozen=True)
class MonthlyDemand:
    month:str
    orders:int
    complete:bool=True
    comparable:bool=True
    shock:bool=False

def seasonal_review(history):
    out=dict(environment="synthetic",auto_action=False,forecast=None)
    if len(history)<36:return out|{"status":"hold_insufficient_annual_history"}
    from datetime import date
    try: ds=[date.fromisoformat(m.month+"-01") for m in history]
    except (ValueError,TypeError):return out|{"status":"hold_invalid_calendar"}
    if any(d.strftime("%Y-%m")!=m.month for d,m in zip(ds,history)) or any(b.year*12+b.month-a.year*12-a.month!=1 for a,b in zip(ds,ds[1:])):
        return out|{"status":"hold_invalid_calendar"}
    if any(not integer(m.orders) or m.complete is not True or m.comparable is not True or m.shock is not False for m in history):
        return out|{"status":"hold_shock_or_incomparable_history"}
    y=[m.orders for m in history]
    # Fixed seasonal naive vs last-month naive, final 12 completed months as rolling one-step holdout.
    errors=[y[i]-y[i-12] for i in range(len(y)-12,len(y))]
    naive=[y[i]-y[i-1] for i in range(len(y)-12,len(y))]
    mae=mean(map(abs,errors)); baseline=mean(map(abs,naive))
    if mae>=baseline or not mean(y[-12:]) or mae/mean(y[-12:])>.35:
        return out|{"status":"hold_no_validated_seasonal_advantage","mae":mae,"naive_mae":baseline}
    radius=max(map(abs,errors));last=ds[-1];pred=y[-12]
    i=last.year*12+last.month
    return out|dict(status="fictional_seasonal_scenario",mae=mae,naive_mae=baseline,
        forecast=dict(month=f"{i//12:04d}-{i%12+1:02d}",low=max(0,pred-radius),base=pred,high=pred+radius),
        uncertainty="empirical one-step residual envelope, not calibrated interval")

@dataclass(frozen=True)
class ChannelOption:
    key:str
    minutes:int
    spend_cents:int
    conservative_incremental_orders:int
    contribution_per_order_cents:int
    max_units:int
    incremental_evidence_verified:bool=False

def marketing_mix(options,*,minutes_budget,cash_budget_cents,fulfillment_slots,fictional=False):
    """Small discrete allocation. Demand estimates must be independently incremental,
    nonoverlapping, conservative, and include quality/suitability and service capacity review.
    No action or causal inference from attribution. Exhaustive finite scenario search.
    """
    out=dict(environment="synthetic",auto_spend=False,auto_marketing_action=False,selection=None)
    if fictional is not True or not all(integer(v) for v in (minutes_budget,cash_budget_cents,fulfillment_slots)):
        return out|{"status":"hold_missing_budgets"}
    if len({o.key for o in options})!=len(options) or any(not o.key or not all(integer(v) for v in
        (o.minutes,o.spend_cents,o.conservative_incremental_orders,o.contribution_per_order_cents,o.max_units))
        or not o.minutes or o.incremental_evidence_verified is not True for o in options):
        return out|{"status":"hold_unverified_incremental_evidence"}
    from math import prod
    from itertools import product
    if prod(o.max_units+1 for o in options)>100000:
        return out|{"status":"hold_scenario_search_limit"}
    best=None
    for counts in product(*(range(o.max_units+1) for o in options)):
        minutes=sum(n*o.minutes for n,o in zip(counts,options))
        cash=sum(n*o.spend_cents for n,o in zip(counts,options))
        orders=sum(n*o.conservative_incremental_orders for n,o in zip(counts,options))
        if minutes>minutes_budget or cash>cash_budget_cents or orders>fulfillment_slots:continue
        gain=sum(n*o.conservative_incremental_orders*o.contribution_per_order_cents for n,o in zip(counts,options))-cash
        score=(gain,-minutes,-cash,counts)
        if best is None or score>best[0]:best=(score,minutes,cash,orders,counts)
    _,minutes,cash,orders,counts=best
    return out|dict(status="fictional_mix_for_owner_review",selection=dict(zip([o.key for o in options],counts)),
        incremental_contribution_cents=best[0][0],marketing_minutes=minutes,cash_spend_cents=cash,
        incremental_orders=orders)

def demo():
    history=[MonthlyDemand(f"{2023+i//12}-{i%12+1:02d}",12+(i%12)*3) for i in range(36)]
    options=[ChannelOption("SYN-education",60,0,2,1500,3,True),ChannelOption("SYN-referral",30,500,1,1500,3,True)]
    return dict(seasonal=seasonal_review(history),marketing=marketing_mix(options,minutes_budget=180,cash_budget_cents=1500,
        fulfillment_slots=6,fictional=True),actual_seasonality=None,actual_incremental_marketing_effect=None)

if __name__=="__main__":print(json.dumps(demo(),indent=2))
