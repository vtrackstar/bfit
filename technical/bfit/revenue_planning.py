"""Bounded fictional revenue-mix comparisons; protected time is a hard constraint."""
from dataclasses import dataclass,asdict
from itertools import product
from math import prod
from .product_lifecycle import MODELS,integer,sid,Hold,require
import json

# Separately identify billable and work units. Neither implies conversion or delivery.
BASIS={
 "individual_program":("paid_order","orders"),
 "video_pack":("paid_pack","credits"),
 "individual_coaching":("paid_invoice","active_clients"),
 "digital_download":("paid_order","orders"),
 "course":("paid_order","learners"),
 "membership":("paid_invoice","active_members"),
 "affiliate":("verified_commission","attributable_conversions"),
 "licensing":("contract_receipt","active_contracts"),
 "group_coaching":("paid_invoice","active_members"),
}
@dataclass(frozen=True)
class Week:
    gross_cents:int
    refunds_cents:int
    fees_cents:int
    direct_cash_cents:int # cash expenses excluding owner time and acquisition
    acquisition_cents:int
    setup_minutes:int
    maintenance_minutes:int
    support_minutes:int
    delivery_minutes:int
    admin_minutes:int
    rework_minutes:int
    work_units:int
    groups:int=0
    @property
    def minutes(self):
        return sum(getattr(self,k) for k in ("setup_minutes","maintenance_minutes","support_minutes","delivery_minutes","admin_minutes","rework_minutes"))
    @property
    def cash_cost(self):
        return self.refunds_cents+self.fees_cents+self.direct_cash_cents+self.acquisition_cents
    @property
    def contribution(self):return self.gross_cents-self.cash_cost

@dataclass(frozen=True)
class Option:
    key:str
    model:str
    expected:tuple
    stress:tuple
    evidence_verified:bool=False # fictional completeness only, not actual evidence
    ongoing_stress_weekly_minutes:int|None=None # reserve beyond the modeled horizon
    exclusive_group:str|None=None

def valid_week(w,model):
    if not isinstance(w,Week) or not all(integer(v) for v in asdict(w).values()):return False
    # Refunds can relate to earlier receipts, so do not cap by same-week gross.
    if model=="group_coaching":
        if (w.groups==0)!=(w.work_units==0) or w.groups>w.work_units:return False
        if w.groups and not w.delivery_minutes:return False
    elif w.groups:return False
    if model in ("individual_program","video_pack","individual_coaching","group_coaching") and w.work_units and not w.delivery_minutes:return False
    return True

def review(options,*,working_ceiling,protected_minutes,existing_minutes,admin_buffer_minutes,
           incremental_cash_budget_cents,ongoing_available_minutes,minimum_contribution_cents,
           obligations_verified=False,nonoverlap_verified=False,fictional=False):
    """Compare bounded portfolios at a common 4-52 week horizon.
    Costs are cash outlays, not imputed labor; contribution is not profit or cash balance.
    Each option represents a complete incremental scenario (choose 0 or 1).
    Do not rely on future sales to pay the modeled stress costs.
    """
    out=dict(environment="synthetic",auto_action=False,actual_metrics=None,
        best_contribution=None,least_time_target=None)
    def hold(reason):return out|{"status":reason}
    if fictional is not True or obligations_verified is not True or nonoverlap_verified is not True:
        return hold("hold_unverified_scenario")
    if not isinstance(options,(list,tuple)) or len(options)>12:return hold("hold_search_bound")
    if not all(isinstance(v,(list,tuple)) for v in (working_ceiling,protected_minutes,existing_minutes,admin_buffer_minutes)):
        return hold("hold_invalid_time_budget")
    n=len(working_ceiling)
    if not 4<=n<=52 or not all(len(v)==n and all(integer(x) and x<=10080 for x in v) for v in (working_ceiling,protected_minutes,existing_minutes,admin_buffer_minutes)):
        return hold("hold_invalid_time_budget")
    if not all(integer(v) for v in (incremental_cash_budget_cents,ongoing_available_minutes,minimum_contribution_cents)) or ongoing_available_minutes>10080:
        return hold("hold_invalid_economic_budget")
    cap=[a-b-c-d for a,b,c,d in zip(working_ceiling,protected_minutes,existing_minutes,admin_buffer_minutes)]
    if min(cap)<0:return hold("hold_existing_overcapacity")
    seen=set()
    for o in options:
        if not isinstance(o,Option) or not sid(o.key) or o.key in seen or o.model not in MODELS or o.evidence_verified is not True:
            return hold("hold_unknown_or_duplicate_option")
        seen.add(o.key)
        if o.exclusive_group is not None and not sid(o.exclusive_group):return hold("hold_invalid_exclusivity")
        if not integer(o.ongoing_stress_weekly_minutes) or o.ongoing_stress_weekly_minutes>10080:
            return hold("hold_unknown_future_commitment")
        if not isinstance(o.expected,tuple) or not isinstance(o.stress,tuple) or len(o.expected)!=n or len(o.stress)!=n:
            return hold("hold_horizon_mismatch")
        for e,s in zip(o.expected,o.stress):
            if not valid_week(e,o.model) or not valid_week(s,o.model):return hold("hold_invalid_week")
            if s.minutes<e.minutes or s.gross_cents>e.gross_cents or s.cash_cost<e.cash_cost or s.work_units<e.work_units or s.groups<e.groups:
                return hold("hold_stress_not_conservative")
        if o.model in ("individual_coaching","membership","group_coaching","licensing"):
            # Do not release recurring workload merely because the forecast ends.
            if o.ongoing_stress_weekly_minutes<o.stress[-1].delivery_minutes+o.stress[-1].support_minutes+o.stress[-1].maintenance_minutes+o.stress[-1].admin_minutes+o.stress[-1].rework_minutes:
                return hold("hold_future_commitment_understated")
    options=sorted(options,key=lambda o:o.key);best=None;least=None;feasible=0
    for flags in product((0,1),repeat=len(options)):
        picked=[o for o,f in zip(options,flags) if f]
        groups=[o.exclusive_group for o in picked if o.exclusive_group is not None]
        if len(groups)!=len(set(groups)):continue
        used=[sum(o.stress[i].minutes for o in picked) for i in range(n)]
        if any(u>c for u,c in zip(used,cap)):continue
        ongoing=sum(o.ongoing_stress_weekly_minutes for o in picked)
        if ongoing>ongoing_available_minutes:continue
        stress_cash=sum(w.cash_cost for o in picked for w in o.stress)
        if stress_cash>incremental_cash_budget_cents:continue
        stress_gain=sum(w.contribution for o in picked for w in o.stress)
        expected_gain=sum(w.contribution for o in picked for w in o.expected)
        expected_minutes=sum(w.minutes for o in picked for w in o.expected)
        total=sum(used)
        row=dict(keys=[o.key for o in picked],stress_contribution_cents=stress_gain,
            expected_contribution_cents=expected_gain,stress_cash_outlay_cents=stress_cash,
            expected_minutes=expected_minutes,stress_minutes=total,weekly_stress_minutes=used,
            weekly_unused_minutes=[c-u for c,u in zip(cap,used)],ongoing_weekly_minutes=ongoing,
            stress_contribution_per_hour_cents=None if total==0 else round(60*stress_gain/total))
        feasible+=1
        score=(stress_gain,-total,-ongoing,expected_gain,tuple(flags))
        if best is None or score>best[0]:best=(score,row)
        if stress_gain>=minimum_contribution_cents:
            score=(-total,-ongoing,stress_gain,expected_gain,tuple(flags))
            if least is None or score>least[0]:least=(score,row)
    return out|dict(status="fictional_comparison_for_review",horizon_weeks=n,feasible_portfolios=feasible,
        best_contribution=best[1],least_time_target=least[1] if least else None,
        minimum_contribution_cents=minimum_contribution_cents,weekly_incremental_capacity=cap)

def demo():
    # Hypothetical four-week cash scenarios, not actual prices or forecasts.
    def weeks(gross,delivery,setup=0,support=0,maintenance=0,units=1):
        return tuple(Week(gross,0,100,100,100,setup if i==0 else 0,maintenance,support,delivery,10,10,units) for i in range(4))
    options=[Option("SYN-program","individual_program",weeks(4000,45),weeks(3500,60),True,0),
        Option("SYN-template","digital_download",weeks(2500,0,120,5,10),weeks(1500,0,150,15,15),True,15)]
    return review(options,working_ceiling=[600]*4,protected_minutes=[120]*4,existing_minutes=[180]*4,
        admin_buffer_minutes=[60]*4,incremental_cash_budget_cents=10000,ongoing_available_minutes=60,
        minimum_contribution_cents=4000,obligations_verified=True,nonoverlap_verified=True,fictional=True)
if __name__=="__main__":print(json.dumps(demo(),indent=2))
