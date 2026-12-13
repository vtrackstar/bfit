"""Bounded synthetic mature-month portfolio comparison; no customer admission."""
from dataclasses import dataclass, replace
from itertools import product
from math import prod
import json


def uint(x, limit=10**9): return type(x) is int and 0<=x<=limit


@dataclass(frozen=True)
class Offer:
    key: str
    price: int
    minimum: int
    maximum: int
    step: int
    normal_cost: int  # all direct cash costs, including fee/refund assumptions
    stress_cost: int
    normal_minutes: int
    stress_minutes: int
    stress_receipt_bps: int = 10000  # collection timing / shortfall sensitivity
    school: bool = False


def review(offers, targets, *, capacity, shared_minutes, shared_stress_minutes,
           fixed_cost, fixed_stress_cost, opening_cash, restricted_cash, floor,
           owner_draw, labor_hourly, tax_bps, school_gate=False, synthetic=False):
    """Enumerate explicit mature-month counts; normal revenue is not guaranteed cash.
    Stress receipts conservative, not accrued profit; reserve transfer is not tax liability.
    Existing counts are minimums. Fixed costs/time include free accounts and provider costs.
    No start/onboarding calendar, borrowing, price changes, or real admission decision.
    """
    def hold(reason): return dict(status='hold',reason=reason,environment='synthetic',auto_action=False)
    if synthetic is not True or type(school_gate) is not bool or not isinstance(offers,tuple) or not 1<=len(offers)<=8 or not isinstance(targets,tuple) or not targets or len(targets)>20:
        return hold('invalid_or_live')
    if not all(uint(v) for v in (*targets,capacity,shared_minutes,shared_stress_minutes,fixed_cost,fixed_stress_cost,opening_cash,restricted_cash,floor,owner_draw,labor_hourly,tax_bps)) or not capacity or not floor or not labor_hourly or tax_bps>10000 or shared_stress_minutes<shared_minutes or fixed_stress_cost<fixed_cost or len(set(targets))!=len(targets):
        return hold('invalid_budget')
    keys=set(); ranges=[]
    for o in offers:
        if not isinstance(o,Offer) or not isinstance(o.key,str) or not o.key or o.key in keys or type(o.school) is not bool or not all(uint(v) for k,v in vars(o).items() if k not in ('key','school')) or not o.price or not o.step or o.minimum>o.maximum or o.maximum>10000 or o.stress_cost<o.normal_cost or o.stress_minutes<o.normal_minutes or o.stress_receipt_bps>10000 or (o.school and not school_gate and o.maximum):
            return hold('invalid_offer_or_school_scope')
        keys.add(o.key); ranges.append(range(o.minimum,o.maximum+1,o.step))
    if prod(map(len,ranges))>500000: return hold('search_bound')
    if opening_cash-restricted_cash<floor: return hold('opening_floor')
    best=None; by_target={t:None for t in targets}; feasible=0; peak=capacity*8//10
    for counts in product(*ranges):
        time=shared_minutes+sum(n*o.normal_minutes for n,o in zip(counts,offers))
        stress_time=shared_stress_minutes+sum(n*o.stress_minutes for n,o in zip(counts,offers))
        if stress_time>peak: continue
        revenue=sum(n*o.price for n,o in zip(counts,offers))
        receipts=sum(n*((o.price*o.stress_receipt_bps+5000)//10000) for n,o in zip(counts,offers))
        cash=revenue-fixed_cost-sum(n*o.normal_cost for n,o in zip(counts,offers))
        stress=receipts-fixed_stress_cost-sum(n*o.stress_cost for n,o in zip(counts,offers))
        available=stress-(max(0,stress)*tax_bps+5000)//10000
        end=opening_cash-restricted_cash+available-owner_draw
        economic=stress-(stress_time*labor_hourly+30)//60
        if end<floor or available<owner_draw or economic<0: continue
        feasible+=1
        row=dict(counts=dict(zip((o.key for o in offers),counts)),revenue=revenue,stress_receipts=receipts,normal_cash_surplus=cash,stress_cash_surplus=stress,stress_after_tax=available,stress_economic=economic,normal_minutes=time,stress_minutes=stress_time,ending_free_cash=end)
        score=(economic,-stress_time,revenue,counts)
        if best is None or score>best[0]: best=(score,row)
        for target in targets:
            if revenue>=target:
                score=(-stress_time,economic,-revenue,counts)
                if by_target[target] is None or score>by_target[target][0]: by_target[target]=(score,row)
    return dict(status='scenario_only' if feasible else 'hold_no_feasible_mix',environment='synthetic',auto_action=False,feasible=feasible,best=best[1] if best else None,targets={str(t):v[1] if v else None for t,v in by_target.items()})


def demo():
    # Explicit hypothetical grid, not approved prices or measured demand.
    offers=(Offer('coach',3500,0,500,10,456,650,8,12,9500),
            Offer('school',25000,0,20,1,4430,5500,60,90,8000,True),
            Offer('personal',19900,0,10,1,1246,1700,180,240,9500),
            Offer('orders',8000,0,20,5,818,1200,60,90,9000))
    args=dict(capacity=9600,shared_minutes=1800,shared_stress_minutes=2100,fixed_cost=19700,fixed_stress_cost=24400,opening_cash=600000,restricted_cash=0,floor=600000,owner_draw=300000,labor_hourly=4000,tax_bps=3000,synthetic=True)
    targets=(500000,1000000,1500000,2500000,5000000)
    return {'mixed':review(offers,targets,school_gate=True,**args),
            'adult_only':review((offers[0],replace(offers[1],maximum=0),*offers[2:]),targets,**args),
            'less_efficient':review((replace(offers[0],normal_minutes=15,stress_minutes=23),*offers[1:]),targets,school_gate=True,**args),
            'part_time':review(offers,targets,school_gate=True,**(args|{'capacity':6000,'owner_draw':0})),
            'limited_demand':review((replace(offers[0],maximum=100),replace(offers[1],maximum=5),*offers[2:]),targets,school_gate=True,**args)}


if __name__=='__main__': print(json.dumps(demo(),indent=2))
