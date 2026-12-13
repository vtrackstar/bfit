"""Synthetic 60-month software-first scenario; no live decisions or accounts."""
from dataclasses import dataclass, replace
import json


def mul(v,bps): return (v*bps+5000)//10000


@dataclass(frozen=True)
class Plan:
    name: str
    coach_starts: tuple  # per month by year
    school_starts: tuple # independent school offers per month by year
    churn: int = 300   # monthly bps, coach and personal
    renewal: int = 8500 # annual school renewal bps
    personal_starts: int = 1
    orders: int = 4
    school_gate: int = 0 # hypothetical first eligible month, 0 disabled
    delay: int = 2
    efficiency_month: int = 25
    support: int = 15
    efficient_support: int = 8
    shared: int = 2400
    efficient_shared: int = 1800
    support_bps: int = 10000
    cost_bps: int = 10000
    opening: int = 200000
    floor: int = 100000
    reserve_target: int = 600000
    personal_reserve_ready: bool = False # hypothetical external evidence only
    draw_need: int = 300000
    part_capacity: int = 6000
    full_capacity: int = 9600
    refund_bps: int = 200
    tax_bps: int = 3000
    free_coaches: int = 4
    free_school: bool = True
    organization_loss_month: int = 0 # one largest equal-price payer fails renewal early, stress only
    obligation_stock: int = 0
    priority: tuple = (0,1,2,3) # personal, coach, school, order; scenario choice


def simulate(p, *, synthetic=False):
    def hold(reason): return dict(status='hold',reason=reason,auto_action=False,environment='synthetic')
    def ui(v,cap=10**9): return type(v) is int and 0<=v<=cap
    if synthetic is not True or not isinstance(p,Plan): return hold('invalid_or_live')
    if not all(isinstance(x,tuple) and len(x)==5 and all(ui(y,1000) for y in x) for x in (p.coach_starts,p.school_starts)): return hold('invalid_schedule')
    skip={'name','coach_starts','school_starts','personal_reserve_ready','free_school','priority'}
    if not all(ui(v) for k,v in vars(p).items() if k not in skip) or type(p.personal_reserve_ready) is not bool or type(p.free_school) is not bool or not isinstance(p.name,str) or not p.name or max(p.churn,p.renewal,p.refund_bps,p.tax_bps)>10000 or max(p.school_gate,p.efficiency_month,p.organization_loss_month)>60 or p.delay>12 or not 0<p.part_capacity<=p.full_capacity or not 0<p.floor<=p.reserve_target or not p.draw_need or p.support_bps<10000 or p.cost_bps<10000: return hold('invalid_plan')
    if not isinstance(p.priority,tuple) or len(p.priority)!=4 or any(type(x) is not int for x in p.priority) or set(p.priority)!={0,1,2,3}: return hold('invalid_priority')
    if not p.school_gate and any(p.school_starts): return hold('school_scope_blocked')
    cash=p.opening; tax_total=0; coach=personal=0; coach_carry=personal_carry=renew_carry=0
    schools=[]; pending={}; ar=0; rows=[]; streak=0; transition=None; ruined=cash<0
    for m in range(1,61):
        y=(m-1)//12; full=transition is not None and m>=transition; cap=p.full_capacity if full else p.part_capacity
        admission_cap=cap*8//10; support=p.efficient_support if p.efficiency_month and m>=p.efficiency_month else p.support
        shared=p.efficient_shared if p.efficiency_month and m>=p.efficiency_month else p.shared
        lost,coach_carry=divmod(coach*p.churn+coach_carry,10000); coach-=min(coach,lost)
        lost_p,personal_carry=divmod(personal*p.churn+personal_carry,10000); personal-=min(personal,lost_p)
        if not coach: coach_carry=0
        if not personal: personal_carry=0
        due=[x for x in schools if x==m]; schools=[x for x in schools if x!=m]
        drop,renew_carry=divmod(len(due)*(10000-p.renewal)+renew_carry,10000)
        renewed=len(due)-drop; schools.extend([m+12]*renewed)
        forced_loss=int(m==p.organization_loss_month and bool(schools))
        if forced_loss: schools.pop(0) # stress: contract termination assumed lawful; no refund modeled
        free_school=bool(p.free_school and p.school_gate and m>=p.school_gate)
        free_cost=mul(p.free_coaches*300+3500*free_school,p.cost_bps)
        free_time=mul(p.free_coaches*support+90*free_school,p.support_bps)+(p.free_coaches*90 if m==1 else 0)+(300 if free_school and m==p.school_gate else 0)
        ctime=mul(support,p.support_bps); ptime=mul(180,p.support_bps); stime=mul(90,p.support_bps)
        work=shared+free_time+coach*ctime+personal*ptime+len(schools)*stime+renewed*30
        # Staged efficiency includes explicit one-time setup; never assumes immediate free implementation.
        setup=bool(p.efficiency_month and m==p.efficiency_month)
        work+=600*setup
        # Protect existing accounts. New admissions limited to 80% time and cash available above floor.
        # Immediate-pay adult starts/orders modeled with positive unit cash contribution; no upfront ad credit.
        # Schools pay later: reserve one month direct delivery cost before admission, plus existing unpaid invoices remain risk.
        base_fixed=mul(15000,p.cost_bps)+20000*setup
        room=max(0,admission_cap-work); opening_free=cash-p.obligation_stock
        new_cash_budget=max(0,opening_free-p.floor-base_fixed-free_cost-coach*mul(300,p.cost_bps)-personal*mul(500,p.cost_bps)-len(schools)*mul(3500,p.cost_bps))
        admitted=[0,0,0,0]; offered=[min(p.personal_starts,max(0,10-personal)),p.coach_starts[y],p.school_starts[y] if p.school_gate and m>=p.school_gate else 0,p.orders]
        # No new activity after insolvency. Complimentary commitments remain costed.
        if not ruined:
            for j in p.priority:
                n,t,k=offered[j],(ptime+60,ctime+45,stime+300,90)[j],(0,500,mul(3500,p.cost_bps),0)[j]
                take=min(n,room//t) if t else n
                if k: take=min(take,new_cash_budget//k)
                admitted[j]=take; room-=take*t; work+=take*t; new_cash_budget-=take*k
        np,nc,ns,no=admitted; coach+=nc; personal+=np; schools.extend([m+12]*ns)
        adult=coach*3500+personal*19900; orders=no*8000; invoice=len(schools)*25000
        if invoice: pending[m+p.delay]=pending.get(m+p.delay,0)+invoice
        collected=pending.pop(m,0); ar+=invoice-collected
        revenue=adult+orders+invoice; receipts=adult+orders+collected
        direct=mul(coach*300+personal*500+len(schools)*3500+no*500,p.cost_bps)+nc*500+free_cost+base_fixed
        # 3.6% plus 30c per modeled payment; school invoices are one per school.
        fee=mul(receipts,360)+30*(coach+personal+no+collected//25000)
        refund=mul(receipts,p.refund_bps); surplus=receipts-direct-fee-refund
        tax=mul(max(0,surplus),p.tax_bps); tax_total+=tax; available=surplus-tax
        draw=p.draw_need if full else 0; before=cash; cash+=available-draw
        free=cash-p.obligation_stock; ruined=ruined or cash<0
        economic=revenue-direct-mul(revenue,360)-30*(coach+personal+no+len(schools))-mul(revenue,p.refund_bps)-(work*4000+30)//60
        good=available>=p.draw_need and economic>0 and work<=admission_cap and free>=p.reserve_target and not ruined
        streak=streak+1 if good else 0
        if transition is None and streak>=6 and p.personal_reserve_ready and m<60: transition=m+1
        assert ar==sum(pending.values()) and cash==before+receipts-direct-fee-refund-tax-draw
        rows.append(dict(month=m,coach=coach,personal=personal,schools=len(schools),new_coach=nc,new_school=ns,renewal_due=len(due),renewed=renewed,forced_loss=forced_loss,orders=no,deferred=sum(offered)-sum(admitted),deferred_by_type=tuple(n-a for n,a in zip(offered,admitted)),revenue=revenue,mrr=adult+invoice,receipts=receipts,receivable=ar,cash=cash,free_cash=free,pre_tax=surplus,tax=tax,draw=draw,available=available,economic=economic,minutes=work,capacity=cap,free_cost=free_cost,full=full,streak=streak))
    first=lambda fn: next((r['month'] for r in rows if fn(r)),None)
    return dict(status='hold' if ruined or any(r['free_cash']<p.floor or r['minutes']>r['capacity'] for r in rows) or p.opening-p.obligation_stock<p.floor else 'scenario_only',environment='synthetic',auto_action=False,months=rows,transition=transition,first_target=first(lambda r:r['revenue']>=1500000),first_capacity=first(lambda r:r['minutes']>r['capacity']),first_floor=0 if p.opening-p.obligation_stock<p.floor else first(lambda r:r['free_cash']<p.floor),minimum_cash=min([p.opening]+[r['cash'] for r in rows]),tax_reserve=tax_total)


def examples():
    b=Plan('adult moderate',(5,8,12,15,18),(0,)*5)
    return [replace(b,name='adult conservative',coach_starts=(2,3,4,5,5),orders=2),b,
            replace(b,name='institutional',school_gate=19,school_starts=(0,1,2,2,2)),
            replace(b,name='accelerated',coach_starts=(10,20,30,40,50),school_gate=13,school_starts=(0,2,4,4,4),churn=200,personal_reserve_ready=True),
            replace(b,name='adverse',coach_starts=(2,3,4,5,5),school_gate=25,school_starts=(0,0,1,1,1),churn=1000,renewal=6000,delay=4,support_bps=20000,cost_bps=20000,refund_bps=500,orders=1,efficiency_month=0,organization_loss_month=37),
            replace(b,name='zero acquisition',coach_starts=(0,)*5,personal_starts=0,orders=0,efficiency_month=0)]


if __name__=='__main__': print(json.dumps({p.name:simulate(p,synthetic=True) for p in examples()},indent=2))
