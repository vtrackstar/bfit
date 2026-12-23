"""Synthetic 12-month joint operating scenario, integer USD cents. No live actions."""
from dataclasses import dataclass, replace
from collections import defaultdict
import json


def uint(v, cap=10**9):
    return type(v) is int and 0 <= v <= cap


def mul(v, bps):
    return (v*bps+5000)//10000


def hold(reason):
    return dict(status='hold', reason=reason, environment='synthetic', auto_action=False)


@dataclass(frozen=True)
class AccountPlan:
    starts: tuple
    price: int
    churn_bps: int
    cash_per_account: int
    minutes_per_account: int
    onboarding_minutes: int
    acquisition_cash: int


@dataclass(frozen=True)
class Organization:
    key: str
    kind: str  # school or gym, district is school with multiple sites
    sites: int
    start: int  # month 1..12
    months: int
    price: int  # monthly equivalent per organization, not per site
    delay: int


@dataclass(frozen=True)
class Scenario:
    coach: AccountPlan
    personal: AccountPlan
    organizations: tuple
    school_gate: bool  # fictional qualification assumption only
    free_coaches: int
    free_school_start: int  # zero means absent
    program_orders: tuple
    program_price: int = 8000
    program_minutes: int = 90
    program_cash: int = 500
    fixed_cash: int = 15000
    shared_minutes: int = 3600
    capacity: int = 9600
    labor_hourly: int = 4000
    opening_cash: int = 0
    cash_floor: int = 100000
    draw: int = 0
    tax_bps: int = 3000
    refund_bps: int = 200
    fee_bps: int = 360
    fee_fixed: int = 30
    support_bps: int = 10000
    infra_bps: int = 10000
    obligation_reserve: int = 0  # explicit constant restricted cash stock, not expense


def simulate(s, *, synthetic=False):
    if synthetic is not True or not isinstance(s,Scenario): return hold('invalid_or_live_input')
    def schedule(v): return isinstance(v,tuple) and len(v)==12 and all(uint(x,10000) for x in v)
    for a in (s.coach,s.personal):
        if not isinstance(a,AccountPlan) or not schedule(a.starts) or not all(uint(v) for k,v in vars(a).items() if k!='starts') or not a.price or a.churn_bps>10000:
            return hold('invalid_account_plan')
    excluded={'coach','personal','organizations','school_gate','program_orders'}
    if not all(uint(v) for k,v in vars(s).items() if k not in excluded) or not schedule(s.program_orders) or type(s.school_gate) is not bool or not s.capacity or not s.labor_hourly or not s.cash_floor or not s.program_price or s.free_school_start>12 or max(s.tax_bps,s.refund_bps,s.fee_bps)>10000:
        return hold('invalid_scenario')
    if not isinstance(s.organizations,tuple) or len(s.organizations)>1000: return hold('invalid_organizations')
    keys=set()
    for o in s.organizations:
        if not isinstance(o,Organization) or not isinstance(o.key,str) or not o.key.startswith('synthetic-') or o.key in keys or o.kind not in ('school','gym') or not all(uint(v) for k,v in vars(o).items() if k not in ('key','kind')) or not 1<=o.start<=12 or not 1<=o.months<=12 or o.start+o.months>13 or not o.sites or not o.price or o.delay>12:
            return hold('invalid_organization')
        keys.add(o.key)
    if (s.free_school_start or any(o.kind=='school' for o in s.organizations)) and not s.school_gate:
        return hold('school_scope_not_qualified_in_scenario')
    cash=s.opening_cash; tax_total=0; ar=0; active=[0,0]; carry=[0,0]; pending=defaultdict(list); rows=[]
    first_cash=0 if cash-s.obligation_reserve<s.cash_floor else None
    first_negative=0 if cash<0 else None; first_capacity=None
    for i in range(12):
        m=i+1; opening_mrr=sum(n*a.price for n,a in zip(active,(s.coach,s.personal)))
        lost_mrr=new_mrr=direct_cash=minutes=0; adult_receipts=adult_count=0; lost_counts=[]
        for j,a in enumerate((s.coach,s.personal)):
            lost,carry[j]=divmod(active[j]*a.churn_bps+carry[j],10000)
            lost=min(lost,active[j]); active[j]-=lost
            if not active[j]: carry[j]=0
            n=a.starts[i]; active[j]+=n; lost_counts.append(lost)
            lost_mrr+=lost*a.price; new_mrr+=n*a.price
            adult_receipts+=active[j]*a.price; adult_count+=active[j]
            direct_cash+=mul(active[j]*a.cash_per_account,s.infra_bps)+n*a.acquisition_cash
            minutes+=mul(active[j]*a.minutes_per_account,s.support_bps)+n*a.onboarding_minutes
        # Complimentary accounts: zero receipts, explicit recurring and initial costs/time.
        free_cash=mul(s.free_coaches*300,s.infra_bps)
        free_minutes=mul(s.free_coaches*15,s.support_bps)+(s.free_coaches*90 if m==1 else 0)
        if s.free_school_start and m>=s.free_school_start:
            free_cash+=mul(3500,s.infra_bps); free_minutes+=mul(90,s.support_bps)+(300 if m==s.free_school_start else 0)
        invoices=0; sites=0; payer_mrr=[]
        for o in s.organizations:
            if o.start<=m<o.start+o.months:
                invoices+=o.price; sites+=o.sites; payer_mrr.append(o.price); pending[m+o.delay].append(o.price)
                direct_cash+=mul(o.sites*3500,s.infra_bps)
                minutes+=mul(o.sites*90,s.support_bps)+(o.sites*300 if m==o.start else 0)
        collected=pending.pop(m,[]); org_cash=sum(collected); ar+=invoices-org_cash
        orders=s.program_orders[i]; programs=orders*s.program_price
        direct_cash+=orders*s.program_cash; minutes+=orders*s.program_minutes
        receipts=adult_receipts+programs+org_cash; revenue=adult_receipts+programs+invoices
        refunds=mul(receipts,s.refund_bps); fees=mul(receipts,s.fee_bps)+s.fee_fixed*(adult_count+orders+len(collected))
        cash_cost=direct_cash+free_cash+s.fixed_cash+refunds+fees
        surplus=receipts-cash_cost; tax=mul(max(0,surplus),s.tax_bps); tax_total+=tax
        before=cash; cash+=surplus-tax-s.draw; free=cash-s.obligation_reserve
        workload=minutes+free_minutes+s.shared_minutes
        economic=revenue-direct_cash-free_cash-s.fixed_cash-mul(revenue,s.refund_bps)-mul(revenue,s.fee_bps)-s.fee_fixed*(adult_count+orders+len(payer_mrr))-(workload*s.labor_hourly+30)//60
        if first_cash is None and free<s.cash_floor: first_cash=m
        if first_negative is None and cash<0: first_negative=m
        if first_capacity is None and workload>s.capacity: first_capacity=m
        assert adult_receipts==opening_mrr+new_mrr-lost_mrr and ar==sum(sum(v) for v in pending.values())
        assert cash==before+receipts-cash_cost-tax-s.draw
        rows.append(dict(month=m,paid_coaches=active[0],personal_clients=active[1],churned=tuple(lost_counts),sites=sites,
                         mrr=adult_receipts+invoices,revenue=revenue,receipts=receipts,receivable=ar,refunds=refunds,fees=fees,
                         free_cash_cost=free_cash,free_minutes=free_minutes,owner_minutes=workload,cash_cost=cash_cost,
                         pre_tax_cash_surplus=surplus,tax_transfer=tax,draw=s.draw,closing_cash=cash,uncommitted_cash=free,
                         economic_surplus=economic,largest_org_mrr=max(payer_mrr,default=0)))
    flags=[k for k,v in [('reserve_floor',first_cash),('negative_cash',first_negative),('capacity',first_capacity)] if v is not None]
    if sum(r['economic_surplus'] for r in rows)<=0: flags.append('annual_economic_shortfall')
    return dict(environment='synthetic',auto_action=False,status='hold_expansion' if flags else 'scenario_for_owner_review',flags=flags,
                months=rows,first_reserve_breach=first_cash,first_negative_cash=first_negative,first_capacity_breach=first_capacity,
                minimum_uncommitted_cash=min([s.opening_cash-s.obligation_reserve]+[r['uncommitted_cash'] for r in rows]),
                annual_revenue=sum(r['revenue'] for r in rows),annual_receipts=sum(r['receipts'] for r in rows),
                annual_economic=sum(r['economic_surplus'] for r in rows),tax_reserve=tax_total,
                annual_pre_tax_cash=sum(r['pre_tax_cash_surplus'] for r in rows),peak_minutes=max(r['owner_minutes'] for r in rows))


def examples():
    coach=AccountPlan((5,)*12,3500,500,300,15,45,500)
    personal=AccountPlan((1,)*12,19900,500,500,180,60,0)
    base=Scenario(coach,personal,(),False,4,0,(4,)*12,opening_cash=200000)
    schools=tuple(Organization('synthetic-school-'+str(i),'school',1,7+i,6-i,25000,2) for i in range(4))
    district=Organization('synthetic-district','school',5,10,3,112500,2)
    gym=Organization('synthetic-gym','gym',1,7,6,17900,0)
    return {'conservative':replace(base,coach=replace(coach,starts=(2,)*12),program_orders=(2,)*12),
            'moderate':base,'institutional':replace(base,organizations=schools,school_gate=True,free_school_start=7),
            'high_growth':replace(base,coach=replace(coach,starts=(15,)*12),organizations=schools+(district,gym),school_gate=True,free_school_start=7),
            'adverse':replace(base,coach=replace(coach,starts=(2,)*12,churn_bps=1000),personal=replace(personal,starts=(0,1)*6,churn_bps=1000),program_orders=(1,)*12,organizations=(Organization('synthetic-delayed','school',1,10,3,25000,3),),school_gate=True,free_school_start=7,support_bps=20000,infra_bps=20000,refund_bps=500),
            'zero_acquisition':replace(base,coach=replace(coach,starts=(0,)*12),personal=replace(personal,starts=(0,)*12),program_orders=(0,)*12)}


if __name__=='__main__':
    print(json.dumps({k:simulate(s,synthetic=True) for k,s in examples().items()},indent=2))
