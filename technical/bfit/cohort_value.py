"""Finite-horizon cohort economics and recurring capacity stress, fictional only."""
from dataclasses import dataclass
from statistics import median
from .pricing import integer
import json

@dataclass(frozen=True)
class Cohort:
    key:str
    enrolled:int
    paid_months:tuple # nested retained original cohort counts; no reactivations
    net_receipts_cents:tuple # after fees/refunds
    direct_cost_cents:tuple # delivery costs, excludes acquisition
    acquisition_cents:int
    mature:bool=False
    reconciled:bool=False

def analyze(c):
    out=dict(environment="synthetic",lifetime_value=None,causal_claim=False,auto_action=False)
    n=len(c.paid_months)
    if c.mature is not True or c.reconciled is not True or n<3 or not integer(c.enrolled,1) or not integer(c.acquisition_cents):
        return out|{"status":"hold_immature_or_unreconciled"}
    if len(c.net_receipts_cents)!=n or len(c.direct_cost_cents)!=n or not all(integer(v) for v in (*c.paid_months,*c.direct_cost_cents)) or not all(type(v) is int for v in c.net_receipts_cents):
        return out|{"status":"hold_invalid_values"}
    if c.paid_months[0]!=c.enrolled or any(b>a for a,b in zip(c.paid_months,c.paid_months[1:])):
        return out|{"status":"hold_non_nested_cohort"}
    contribution=sum(c.net_receipts_cents)-sum(c.direct_cost_cents)-c.acquisition_cents
    return out|dict(status="observed_fictional_horizon_only",months=n,retention=[x/c.enrolled for x in c.paid_months],
        contribution_cents=contribution,contribution_per_enrolled_cents=contribution/c.enrolled,
        monthly_conditional_churn=[None if a==0 else 1-b/a for a,b in zip(c.paid_months,c.paid_months[1:])])

def capacity_stress(*,existing_weekly_minutes,weekly_capacity,starts,minutes_per_client,verified=False):
    out=dict(environment="synthetic",auto_enroll=False)
    if verified is not True or len(starts)!=len(weekly_capacity) or not starts or not all(integer(v) for v in (*starts,*weekly_capacity,existing_weekly_minutes)) or not integer(minutes_per_client,1):
        return out|{"status":"hold_invalid_capacity"}
    # No churn relied upon. Existing minutes must include protected obligations.
    active=0;rows=[]
    for i,(n,cap) in enumerate(zip(starts,weekly_capacity),1):
        active+=n;used=existing_weekly_minutes+active*minutes_per_client
        rows.append(dict(week=i,new_clients=active,used_minutes=used,remaining_minutes=cap-used))
    return out|dict(status="hold_future_overcapacity" if any(r["remaining_minutes"]<0 for r in rows) else "scenario_for_review",weeks=rows)

def demo():
    c=Cohort("SYN-premium",20,(20,17,15),(398000,338300,298500),(200000,170000,150000),40000,True,True)
    return dict(cohort=analyze(c),capacity=capacity_stress(existing_weekly_minutes=1045,weekly_capacity=[1860]*12,starts=[2]*12,minutes_per_client=35,verified=True),
                seasonal_forecast=None,causal_marketing_allocation=None,actual_customer_outcomes=None)

if __name__=="__main__":print(json.dumps(demo(),indent=2))
