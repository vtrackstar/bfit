"""Synthetic institutional contract, roster and workload planning. USD integer cents."""
from dataclasses import dataclass, replace
from collections import defaultdict
import json


def uint(v, limit=10**9):
    return type(v) is int and 0 <= v <= limit


def hold(reason):
    return dict(environment="synthetic", status="hold", reason=reason, auto_action=False)


@dataclass(frozen=True)
class School:
    key: str
    teams: tuple  # tuples of school-scoped synthetic athlete IDs


@dataclass(frozen=True)
class Contract:
    key: str
    schools: tuple  # exclusive billing scope, no overlapping contracts
    total_cents: int  # locked term value, not current list price
    start: int  # zero-based month in 12-month horizon
    months: int
    upfront: bool
    delay: int  # months between invoice and collection
    seat_cap: int  # summed unique school memberships, no cross-school identity assumption
    onboarding_minutes: int  # contract-level implementation
    coordination_minutes: int  # contract-level monthly support


@dataclass(frozen=True)
class Costs:
    fee_bps: int
    fee_fixed: int
    active_school_cash: int
    athlete_cash: int
    inactive_school_cash: int
    school_support_minutes: int
    per_100_athlete_minutes: int
    school_onboarding_minutes: int
    shared_cash: int
    labor_hourly: int


def fictional(v):
    return isinstance(v, str) and v.startswith('synthetic-') and 10 < len(v) <= 100


def evaluate(schools, contracts, costs, *, capacity, other_minutes, opening_cash,
             cash_floor, synthetic=False):
    """12 months, no opening receivables/prepayments; separate cash and service value.
    Conservative unearned-collection stock, not a legal reserve or GAAP conclusion.
    Other work reserved before institutional expansion; no actual authorization.
    """
    if synthetic is not True or not isinstance(costs, Costs) or not all(uint(v) for v in vars(costs).values()) or costs.fee_bps>10000 or not costs.labor_hourly:
        return hold('invalid_costs_or_environment')
    if not all(isinstance(x,(list,tuple)) and len(x)==12 and all(uint(v) for v in x) for x in (capacity,other_minutes)) or not all(uint(v) for v in (opening_cash,cash_floor)) or not cash_floor:
        return hold('invalid_capacity_or_cash')
    if not isinstance(schools,(list,tuple)) or not isinstance(contracts,(list,tuple)) or not schools or not contracts or len(schools)>1000 or len(contracts)>1000:
        return hold('invalid_scope')
    roster={}; entry_count=0
    for s in schools:
        if not isinstance(s,School) or not fictional(s.key) or s.key in roster or not isinstance(s.teams,tuple) or not s.teams or len(s.teams)>100:
            return hold('invalid_school')
        if any(not isinstance(t,tuple) or len(t)>10000 or any(not fictional(a) for a in t) or len(set(t))!=len(t) for t in s.teams):
            return hold('invalid_team_roster')
        entry_count+=sum(map(len,s.teams))
        if entry_count>1000000: return hold('roster_limit')
        roster[s.key]=(len(set(a for t in s.teams for a in t)),sum(map(len,s.teams)))
    used=set(); keys=set(); events=[defaultdict(int) for _ in range(12)]; prepaid=[0]*12; receivable=[0]*12; summaries=[]; flags=[]
    for c in contracts:
        if not isinstance(c,Contract) or not fictional(c.key) or c.key in keys or not isinstance(c.schools,tuple) or not c.schools or any(not fictional(s) for s in c.schools) or len(set(c.schools))!=len(c.schools) or any(s not in roster or s in used for s in c.schools):
            return hold('invalid_or_overlapping_contract')
        if not all(uint(getattr(c,k)) for k in ('total_cents','start','months','delay','seat_cap','onboarding_minutes','coordination_minutes')) or type(c.upfront) is not bool or not c.months or c.start+c.months>12 or c.delay>12 or not c.seat_cap or not c.total_cents:
            return hold('invalid_contract_terms')
        keys.add(c.key); used.update(c.schools)
        seats=sum(roster[s][0] for s in c.schools); entries=sum(roster[s][1] for s in c.schools); n=len(c.schools)
        if seats>c.seat_cap: flags.append('seat_cap_exceeded:'+c.key)
        q,r=divmod(c.total_cents,c.months)
        value=[0]*12; invoices=[0]*12; collected=[0]*12
        for m in range(c.start,c.start+c.months):
            value[m]=q+int(m-c.start<r)
            if not c.upfront: invoices[m]=value[m]
        if c.upfront: invoices[c.start]=c.total_cents
        cum_cash=cum_value=cum_invoice=0
        for m in range(12):
            if m>=c.delay: collected[m]=invoices[m-c.delay]
            e=events[m]; e['service_value']+=value[m]; e['invoiced']+=invoices[m]; e['collected']+=collected[m]
            if collected[m]: e['fees']+=(collected[m]*costs.fee_bps+5000)//10000+costs.fee_fixed
            if invoices[m]: e['modeled_invoice_fees']+=(invoices[m]*costs.fee_bps+5000)//10000+costs.fee_fixed
            active=c.start<=m<c.start+c.months
            e['delivery_cash']+=n*(costs.active_school_cash if active else costs.inactive_school_cash)+(seats*costs.athlete_cash if active else 0)
            if active:
                e['support_minutes']+=n*costs.school_support_minutes+sum((roster[s][0]+99)//100 for s in c.schools)*costs.per_100_athlete_minutes+c.coordination_minutes
            if m==c.start: e['onboarding_minutes']+=n*costs.school_onboarding_minutes+c.onboarding_minutes
            cum_cash+=collected[m]; cum_invoice+=invoices[m]; cum_value+=value[m]
            prepaid[m]+=max(0,cum_cash-cum_value); receivable[m]+=cum_invoice-cum_cash
        summaries.append(dict(key=c.key,schools=n,unique_school_memberships=seats,sport_entries=entries,seat_cap=c.seat_cap,term_value=c.total_cents))
    if used!=set(roster): return hold('uncontracted_school_scope')
    cash=opening_cash; rows=[]; min_free=cash; peak=0
    for m,e in enumerate(events):
        direct_minutes=e['support_minutes']+e['onboarding_minutes']; total_minutes=direct_minutes+other_minutes[m]; peak=max(peak,total_minutes)
        cash_cost=e['delivery_cash']+e['fees']+costs.shared_cash
        imputed_labor=(direct_minutes*costs.labor_hourly+30)//60
        cash+=e['collected']-cash_cost; free=cash-prepaid[m]; min_free=min(min_free,free)
        if total_minutes>capacity[m]: flags.append('capacity_exceeded_month_'+str(m+1))
        rows.append(dict(month=m+1,**dict(e),cash_cost=cash_cost,imputed_institutional_labor=imputed_labor,
                         service_contribution=e['service_value']-e['delivery_cash']-costs.shared_cash-e['modeled_invoice_fees']-imputed_labor,total_minutes=total_minutes,
                         receivable=receivable[m],unearned_collection_reserve=prepaid[m],closing_cash=cash,uncommitted_cash=free))
    contribution=sum(x['service_contribution'] for x in rows)
    if contribution<=0: flags.append('nonpositive_modeled_contribution')
    if min_free<cash_floor: flags.append('cash_floor_breach')
    return dict(environment='synthetic',status='hold_expansion' if flags else 'scenario_for_owner_review',auto_action=False,
                contracts=summaries,months=rows,term_value=sum(c.total_cents for c in contracts),collected=sum(x['collected'] for x in rows),
                ending_receivable=receivable[-1],minimum_uncommitted_cash=min_free,peak_total_minutes=peak,modeled_contribution=contribution,flags=flags)


def demo():
    schools=[School('synthetic-school-'+str(i),(tuple('synthetic-athlete-'+str(a) for a in range(300)),tuple('synthetic-athlete-'+str(a) for a in range(250,400)))) for i in range(5)]
    separate=[Contract('synthetic-contract-'+str(i),(s.key,),300000,0,12,False,0,600,60,30) for i,s in enumerate(schools)]
    district=Contract('synthetic-district',tuple(s.key for s in schools),1350000,0,12,True,2,3000,180,60)
    costs=Costs(360,30,1500,5,1000,45,10,120,10000,4000)
    p=dict(capacity=[9600]*12,other_minutes=[8400]*12,opening_cash=100000,cash_floor=50000,synthetic=True)
    return dict(separate=evaluate(schools,separate,costs,**p),district=evaluate(schools,[district],costs,**p),
                seasonal=evaluate(schools,[replace(district,total_cents=1012500,months=9)],costs,**p),
                support_shock=evaluate(schools,[district],replace(costs,school_support_minutes=90,per_100_athlete_minutes=20),**p))


if __name__=='__main__': print(json.dumps(demo(),indent=2))
