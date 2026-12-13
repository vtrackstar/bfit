from dataclasses import dataclass

@dataclass(frozen=True)
class Scenario:
    name: str
    acquisition: bool=False
    trainer: bool=False
    stress: bool=False

def simulate(s, opening=2000, draw=0):
    # Expected accounts, not actual discrete contracts; school starts explicit.
    coach=personal=family=schools=0.0
    cash=opening; taxes=0.; minimum=cash; rows=[]; pending={}; cumulative=0
    for m in range(1,13):
        hiring=m>=4 and s.acquisition
        training=m>=4 and s.trainer
        conversion=.5 if s.stress else 1
        retention=.90 if s.stress else .95
        new_coach=(6 if hiring else 3)*conversion
        new_personal=min(1*conversion,max(0,12-personal*retention))
        new_family=min(2*conversion,max(0,16-family*retention)) if training else 0
        coach=coach*retention+new_coach
        personal=personal*retention+new_personal
        family=family*retention+new_family
        new_school=1 if not s.stress and (m==7 or (hiring and m==10)) else 0
        schools+=new_school
        # Full-month price; schools invoice monthly with two-month lag.
        invoice=schools*250
        pending[m+2]=invoice
        school_cash=pending.pop(m,0)
        coaching_cash=(personal+family)*199
        software_cash=coach*35
        revenue=coaching_cash+software_cash+invoice
        receipts=coaching_cash+software_cash+school_cash
        fee=receipts*.036+.30*(personal+family+coach+(school_cash/250))
        support_factor=2 if s.stress else 1
        # Owner hours include base business operations, selling, coaching, software support and school implementation.
        owner_hours=50+(8 if hiring else 12)+personal*3+new_personal+coach*.25*support_factor+new_coach*.75+schools*1.5*support_factor+new_school*5+family*.5+new_family*.5+(3 if hiring else 0)+(4 if m==4 and hiring else 0)+(4 if m==4 and training else 0)
        sales_pay=384*(1.2 if s.stress else 1) if hiring else 0 # 16h x $20 x 1.2 loaded multiplier
        trainer_hours=max(4,family*3*support_factor+new_family+2) if training else 0
        trainer_pay=trainer_hours*30*(1.2 if s.stress else 1)
        hire_fixed=75*(int(hiring)+int(training))+ (250*(int(hiring)+int(training)) if m==4 else 0)
        costs=fee+150+coach*3+5*(personal+family)+35*schools+sales_pay+trainer_pay+hire_fixed
        cash_surplus=receipts-costs
        reserve=max(0,cash_surplus)*.30
        cash+=cash_surplus-reserve-draw
        taxes+=reserve; minimum=min(cash,minimum)
        # same recurring fee assumptions on invoices for economic view; cash and economics not added
        earned_fee=revenue*.036+.30*(personal+family+coach+schools)
        economic=revenue-(costs-fee+earned_fee)-owner_hours*40
        rows.append(dict(month=m,coach=coach,personal=personal,family=family,schools=schools,revenue=revenue,receipts=receipts,costs=costs,owner_hours=owner_hours,trainer_hours=trainer_hours,sales_pay=sales_pay,trainer_pay=trainer_pay,cash_surplus=cash_surplus,reserve=reserve,cash=cash,economic=economic,receivable=sum(pending.values())))
    return rows, minimum, taxes

if __name__=='__main__':
    for s in [Scenario('solo'),Scenario('relations',True),Scenario('both',True,True),Scenario('solo stress',stress=True),Scenario('relations stress',True,False,True),Scenario('both stress',True,True,True)]:
        r,m,t=simulate(s); a=r[-1]; print(s.name, 'end', {k:round(a[k],1) for k in ['coach','personal','family','schools','revenue','receipts','owner_hours','trainer_hours','sales_pay','trainer_pay','cash','economic','receivable']}, 'annual revenue',round(sum(x['revenue'] for x in r)), 'annual receipts',round(sum(x['receipts'] for x in r)), 'cash surplus',round(sum(x['cash_surplus'] for x in r)), 'economic',round(sum(x['economic'] for x in r)), 'min cash',round(m), 'tax',round(t), 'peak owner',round(max(x['owner_hours'] for x in r),1),'family pay',round(sum(x['sales_pay']+x['trainer_pay'] for x in r)))
        print('months',[(x['month'],round(x['revenue']),round(x['cash']),round(x['owner_hours'],1)) for x in r])
