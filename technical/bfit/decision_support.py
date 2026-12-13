"""Twelve-month cross-model adapter. Synthetic only; never authorizes action."""
from dataclasses import dataclass
from collections import defaultdict
from .retention import bridge, Account, Change
from .sustainability import portfolio, Segment, uint
from .institutional import evaluate, Costs, School, Contract
from .scale_resources import infrastructure, Plan, Resource


@dataclass(frozen=True)
class Month:
    changes: tuple
    orders: int
    free_coaches: int
    free_new: int
    resources: tuple
    fixed_cash: int  # non-provider overhead only
    shared_minutes: int
    capacity: int
    refunds_cash: int
    refunds_economic: int
    tax_transfer: int
    draw: int
    other_obligation_stock: int


@dataclass(frozen=True)
class Terms:
    fee_bps: int = 360
    fee_fixed: int = 30
    coach_minutes: int = 15
    coach_onboard: int = 45
    coach_acquisition: int = 500
    personal_minutes: int = 180
    personal_onboard: int = 60
    order_price: int = 8000
    order_minutes: int = 90
    order_cash: int = 500  # non-provider delivery expense
    free_minutes: int = 15
    free_onboard: int = 90
    labor_hourly: int = 4000


def hold(reason):
    return dict(status='hold',reason=reason,environment='synthetic',auto_action=False)


def run(opening, inactive, months, *, terms, plan, provider_budget, schools=(), contracts=(),
        institution_costs=None, school_gate=False, opening_cash=0, opening_obligation_stock=0,
        cash_floor=100000, synthetic=False):
    """One provider plan, twelve closed-month hypothetical inputs. No opening school AR/prepayment.
    Adult subscriptions settle in month billed, changes occur before billing; no proration.
    Institution delivery cost excludes provider costs. Tax/draw/other obligation stocks explicit.
    Uses actual retention, portfolio, institutional and infrastructure helpers.
    """
    if synthetic is not True or type(school_gate) is not bool or not isinstance(terms,Terms) or not isinstance(plan,Plan):
        return hold('invalid_or_live')
    if not all(uint(v,10**7) for v in vars(terms).values()) or terms.fee_bps>10000 or not terms.labor_hourly or not terms.order_price:
        return hold('invalid_terms')
    if not all(uint(v) for v in (provider_budget,opening_cash,opening_obligation_stock,cash_floor)) or not cash_floor or not isinstance(months,tuple) or len(months)!=12:
        return hold('invalid_calendar')
    if not isinstance(opening,tuple) or not isinstance(inactive,tuple) or any(not isinstance(a,Account) or a.segment not in ('coach','personal') for a in opening+inactive):
        return hold('invalid_adult_accounts')
    if not isinstance(schools,tuple) or not isinstance(contracts,tuple) or bool(schools)!=bool(contracts):
        return hold('invalid_school_scope')
    if schools:
        if not school_gate or not isinstance(institution_costs,Costs) or institution_costs.shared_cash or institution_costs.labor_hourly!=terms.labor_hourly or institution_costs.fee_bps!=terms.fee_bps or institution_costs.fee_fixed!=terms.fee_fixed:
            return hold('school_gate_or_overlapping_costs')
        inst=evaluate(schools,contracts,institution_costs,capacity=[10**9]*12,other_minutes=[0]*12,opening_cash=0,cash_floor=1,synthetic=True)
        if inst['status']=='hold': return hold('institution:'+inst['reason'])
        if any(f.startswith('seat_cap_exceeded:') for f in inst['flags']):
            return hold('institution_seat_cap')
        inst_rows=inst['months']
    else:
        inst_rows=[{}]*12
    cash=opening_cash; prior_free=opening_obligation_stock; first_floor=0 if cash-prior_free<cash_floor else None
    first_capacity=None; flags=[]; rows=[]; active=opening; dormant=inactive; prior_count=0
    for i,(m,s) in enumerate(zip(months,inst_rows),1):
        if not isinstance(m,Month) or not isinstance(m.changes,tuple) or any(not isinstance(c,Change) or c.segment not in ('coach','personal') for c in m.changes) or not isinstance(m.resources,tuple) or not all(uint(v,10**9) for k,v in vars(m).items() if k not in ('changes','resources')) or not m.capacity or m.free_new>m.free_coaches or m.free_coaches>prior_count+m.free_new:
            return hold('invalid_month:'+str(i))
        prior_count=m.free_coaches
        b=bridge(active,dormant,m.changes,complete=True,synthetic=True)
        if b['status']=='hold': return hold('retention:'+b['reason'])
        active=b['active']; dormant=b['inactive']
        new_keys={c.key for c in m.changes if c.kind in ('new','reactivate')}
        groups=defaultdict(lambda:[0,0])
        for a in active:
            g=groups[(a.segment,a.mrr)]; g[0]+=1; g[1]+=int(a.key in new_keys)
        segments=[]
        for (kind,price),(n,new) in sorted(groups.items()):
            coach=kind=='coach'
            segments.append(Segment(kind+'-'+str(price),n,new,price,terms.fee_bps,terms.fee_fixed,0,
                                    terms.coach_minutes if coach else terms.personal_minutes,
                                    terms.coach_onboard if coach else terms.personal_onboard,
                                    terms.coach_acquisition if coach else 0,0))
        segments.extend([Segment('program_orders',m.orders,0,terms.order_price,terms.fee_bps,terms.fee_fixed,terms.order_cash,terms.order_minutes,0,0,0),
                         Segment('complimentary',m.free_coaches,m.free_new,0,0,0,0,terms.free_minutes,terms.free_onboard,0,0)])
        infra=infrastructure(m.resources,[plan],budget=provider_budget,synthetic=True)
        if infra['status']=='hold': return hold('infrastructure:'+infra['reason'])
        meter=infra['plans'][0]; flags.extend('month_'+str(i)+':'+f for f in meter['flags'])
        p=portfolio(segments,shared_cash_cost=m.fixed_cash+meter['normal_cost'],shared_minutes=m.shared_minutes,
                    available_minutes=m.capacity,labor_hourly_cents=terms.labor_hourly,synthetic=True)
        if p['status']=='hold': return hold('portfolio:'+p['reason'])
        flags.extend('month_'+str(i)+':negative_paid_segment:'+r['key'] for r in p['segments'] if r['key']!='complimentary' and r['direct_contribution']<0)
        adult_value=p['totals']['revenue']
        if adult_value!=b['closing_mrr']+m.orders*terms.order_price: return hold('adult_bridge_mismatch')
        get=lambda k:s.get(k,0)
        revenue=adult_value+get('service_value'); receipts=adult_value+get('collected')
        operating=p['totals']['direct_cash_cost']+p['shared_cash_cost']+get('delivery_cash')
        surplus=receipts-operating-get('fees')-m.refunds_cash
        economic=p['economic_surplus']+get('service_contribution')-m.refunds_economic
        minutes=p['total_minutes']+get('support_minutes')+get('onboarding_minutes')
        cash+=surplus-m.tax_transfer-m.draw
        obligation=m.other_obligation_stock+get('unearned_collection_reserve')
        free=cash-obligation
        if first_floor is None and free<cash_floor: first_floor=i
        if first_capacity is None and minutes>m.capacity: first_capacity=i
        if minutes>m.capacity*8//10: flags.append('month_'+str(i)+':capacity_buffer')
        if economic<=0: flags.append('month_'+str(i)+':economic_shortfall')
        rows.append(dict(month=i,revenue=revenue,receipts=receipts,adult_mrr=b['closing_mrr'],
                         gross_retention=b['gross_revenue_retention'],net_retention=b['net_revenue_retention'],
                         free_coaches=m.free_coaches,provider_cash=meter['normal_cost'],provider_stress_cash=meter['stress_cost'],
                         school_receivable=get('receivable'),school_unearned=get('unearned_collection_reserve'),
                         economic=economic,pre_tax_cash=surplus,tax_transfer=m.tax_transfer,draw=m.draw,
                         owner_minutes=minutes,capacity=m.capacity,closing_cash=cash,obligation_stock=obligation,free_cash=free))
    if first_floor is not None: flags.append('cash_floor')
    if first_capacity is not None: flags.append('capacity')
    assert cash==opening_cash+sum(r['pre_tax_cash']-r['tax_transfer']-r['draw'] for r in rows)
    return dict(environment='synthetic',auto_action=False,status='hold_expansion' if flags else 'scenario_for_owner_review',
                flags=flags,months=rows,first_floor=first_floor,first_capacity=first_capacity,
                annual_revenue=sum(r['revenue'] for r in rows),annual_receipts=sum(r['receipts'] for r in rows),
                annual_economic=sum(r['economic'] for r in rows),minimum_free_cash=min([opening_cash-opening_obligation_stock]+[r['free_cash'] for r in rows]))


def demo():
    from .scale_resources import Meter
    from dataclasses import replace
    plan=Plan('fictional-provider',2500,(Meter('writes','thousand',100,500,10,100),))
    a=(Account('synthetic-coach-a','coach',3500),Account('synthetic-coach-b','coach',3000))
    m=Month((),2,4,4,(Resource('writes','thousand',80,120),),12500,2400,9600,0,0,0,0,0)
    months=(m,)+tuple(replace(m,free_new=0,changes=(Change('synthetic-coach-'+str(i),'new',3500,'coach'),)) for i in range(2,13))
    school=School('synthetic-school-a',(('synthetic-athlete-a','synthetic-athlete-b'),('synthetic-athlete-b',)))
    contract=Contract('synthetic-contract-a',(school.key,),300000,0,12,True,2,10,60,30)
    costs=Costs(360,30,3500,0,0,90,0,300,0,4000)
    args=dict(terms=Terms(),plan=plan,provider_budget=5000,opening_cash=200000,cash_floor=100000,synthetic=True)
    return {'adult':run(a,(),months,**args),
            'school':run(a,(),months,schools=(school,),contracts=(contract,),institution_costs=costs,school_gate=True,**args),
            'usage_stress':run(a,(),tuple(replace(x,resources=(Resource('writes','thousand',400,600),)) for x in months),**args)}


if __name__=='__main__':
    import json
    print(json.dumps(demo(),indent=2))
