"""Synthetic capacity and resource cost comparisons; never hire, buy or upgrade."""
from dataclasses import dataclass


def uint(v, limit=10**9):
    return type(v) is int and 0<=v<=limit


def hold(reason):
    return dict(status='hold',reason=reason,environment='synthetic',auto_action=False)


@dataclass(frozen=True)
class MonthWork:
    owner_only: int
    delegable: int
    automation_eligible: int  # subset of delegable minutes
    revenue_contribution: int  # cash before modeled intervention and owner labor


@dataclass(frozen=True)
class Option:
    key: str
    saved_bps: int
    setup_minutes: int
    setup_cash: int
    maintenance_minutes: int
    monthly_cash: int
    delegate_minutes: int  # usable service capacity, not paid hours
    delegate_cash: int  # full loaded cost for that capacity
    review_bps: int  # owner review minutes per delegated minute


def workforce(work, options, *, owner_capacity, owner_hourly, opening_cash, floor,
              synthetic=False):
    """12 months. Automation setup charged in month 1, benefits start month 2.
    No owner draws/taxes, restricted cash or debt; input contribution is already net of other cash costs.
    All existing obligations included in work; no capacity inferred from revenue.
    """
    if synthetic is not True or not all(uint(x) for x in (owner_capacity,owner_hourly,opening_cash,floor)) or not owner_capacity or not owner_hourly or not floor:
        return hold('invalid_or_live_inputs')
    if not isinstance(work,(list,tuple)) or len(work)!=12 or any(not isinstance(w,MonthWork) or not all(uint(v) for v in vars(w).values()) or w.automation_eligible>w.delegable for w in work):
        return hold('invalid_work')
    if not isinstance(options,(list,tuple)) or not options or len(options)>100:
        return hold('invalid_options')
    result=[]; keys=set()
    for o in options:
        if not isinstance(o,Option) or not isinstance(o.key,str) or not o.key or o.key in keys or not all(uint(v) for k,v in vars(o).items() if k!='key') or o.saved_bps>10000 or o.review_bps>10000 or (o.delegate_minutes and not o.delegate_cash):
            return hold('invalid_option')
        keys.add(o.key); cash=opening_cash; min_cash=cash; peak=0; economic=0; cash_cost=0; rows=[]
        for i,w in enumerate(work):
            saved=w.automation_eligible*o.saved_bps//10000 if i else 0
            delegated=min(w.delegable-saved,o.delegate_minutes)
            review=(delegated*o.review_bps+9999)//10000
            minutes=w.owner_only+w.delegable-saved-delegated+review+o.maintenance_minutes+(o.setup_minutes if i==0 else 0)
            cost=o.monthly_cash+o.delegate_cash+(o.setup_cash if i==0 else 0)
            cash_cost+=cost; surplus=w.revenue_contribution-cost; cash+=surplus
            economic+=surplus-(minutes*owner_hourly+30)//60
            peak=max(peak,minutes); min_cash=min(min_cash,cash)
            rows.append(dict(month=i+1,owner_minutes=minutes,delegated_minutes=delegated,saved_minutes=saved,cash_cost=cost,closing_cash=cash))
        flags=[]
        if peak>owner_capacity: flags.append('peak_capacity')
        if min_cash<floor: flags.append('cash_floor')
        if economic<=0: flags.append('nonpositive_economic_result')
        result.append(dict(key=o.key,status='hold_expansion' if flags else 'scenario_for_owner_review',flags=flags,
                           peak_owner_minutes=peak,minimum_cash=min_cash,annual_intervention_cash=cash_cost,
                           annual_economic_surplus=economic,months=rows))
    return dict(status='comparison_only',environment='synthetic',auto_action=False,options=result)


@dataclass(frozen=True)
class Resource:
    key: str
    unit: str
    demand: int
    peak_demand: int


@dataclass(frozen=True)
class Meter:
    key: str
    unit: str
    included: int
    hard_limit: int
    overage_block: int
    overage_cents: int


@dataclass(frozen=True)
class Plan:
    key: str
    base_cents: int
    meters: tuple


def infrastructure(resources, plans, *, budget, synthetic=False):
    """Independent metered plan comparisons. Provider rates/limits supplied, not verified.
    Demand is billable-period units; peak is same units under stress, not concurrency unless modeled separately.
    No capacity/performance guarantee from quota arithmetic. No auto purchase.
    """
    if synthetic is not True or not uint(budget) or not isinstance(resources,(list,tuple)) or not resources or len(resources)>100 or not isinstance(plans,(list,tuple)) or not plans or len(plans)>100:
        return hold('invalid_or_live_inputs')
    def key(v): return isinstance(v,str) and bool(v.strip())
    if any(not isinstance(r,Resource) or not key(r.key) or not key(r.unit) or not uint(r.demand) or not uint(r.peak_demand) or r.peak_demand<r.demand for r in resources):
        return hold('invalid_resource')
    demand={r.key:r for r in resources}
    if len(demand)!=len(resources): return hold('duplicate_resource')
    out=[]; keys=set()
    for p in plans:
        if not isinstance(p,Plan) or not key(p.key) or p.key in keys or not uint(p.base_cents) or not isinstance(p.meters,tuple) or len(p.meters)!=len(demand): return hold('invalid_plan')
        keys.add(p.key); base=peak=p.base_cents; flags=[]; used=set(); details=[]
        for m in p.meters:
            if not isinstance(m,Meter) or not key(m.key) or m.key in used or m.key not in demand or m.unit!=demand[m.key].unit or not all(uint(v) for k,v in vars(m).items() if k not in ('key','unit')) or m.included>m.hard_limit or not m.hard_limit or not m.overage_block:
                return hold('invalid_or_incompatible_meter')
            used.add(m.key); r=demand[m.key]
            def charge(n): return ((max(0,n-m.included)+m.overage_block-1)//m.overage_block)*m.overage_cents
            base+=charge(r.demand); peak+=charge(r.peak_demand)
            if r.peak_demand>m.hard_limit: flags.append('hard_limit:'+r.key)
            if r.demand*10>=m.hard_limit*7: flags.append('headroom_review:'+r.key)
            details.append(dict(key=r.key,unit=r.unit,normal_cents=charge(r.demand),stress_cents=charge(r.peak_demand),normal_headroom=m.hard_limit-r.demand,stress_headroom=m.hard_limit-r.peak_demand))
        if peak>budget: flags.append('stress_budget')
        out.append(dict(key=p.key,status='hold_expansion' if flags else 'scenario_for_owner_review',flags=flags,normal_cost=base,stress_cost=peak,meters=details))
    return dict(status='comparison_only',environment='synthetic',auto_action=False,plans=out)
