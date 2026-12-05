"""Synthetic cash stress and owner-transition screening, not accounting or tax advice."""
from dataclasses import dataclass, asdict
from statistics import median
from contextlib import closing
from datetime import date
import sqlite3
import json
from .core import ROOT
from .pricing import integer

@dataclass(frozen=True)
class Month:
    month:str
    recurring_receipts:int
    one_time_receipts:int
    refunds:int
    fees:int
    operating_cash_costs:int
    other_cash_costs:int
    tax_reserve_transfer:int
    owner_draw:int
    obligation_reserve:int  # end-of-month restricted amount, stock not flow
    complete:bool=True
    reconciled:bool=False

def valid_months(months):
    if not months: return False
    prev=None
    for m in months:
        try:
            d=date.fromisoformat(m.month+"-01")
        except (TypeError,ValueError): return False
        if d.strftime("%Y-%m")!=m.month: return False
        idx=d.year*12+d.month
        if prev is not None and idx!=prev+1: return False
        prev=idx
        if m.complete is not True or m.reconciled is not True: return False
        if not all(integer(v) for k,v in asdict(m).items() if k not in ("month","complete","reconciled")): return False
    return True

def cash_report(months,opening_operating_cash,*,synthetic=False):
    """Integer cents. Operating cash excludes already segregated tax reserves.
    No transfers back or financing inflows in this simplified scenario.
    """
    out=dict(environment="synthetic",auto_action=False,months=[],totals=None)
    if synthetic is not True or not integer(opening_operating_cash) or not valid_months(months):
        return out|{"status":"hold_missing_or_unreconciled_inputs"}
    cash=opening_operating_cash
    rows=[]
    for m in months:
        gross=m.recurring_receipts+m.one_time_receipts
        net=gross-m.refunds-m.fees
        pre_reserve=net-m.operating_cash_costs-m.other_cash_costs
        available=pre_reserve-m.tax_reserve_transfer
        change=available-m.owner_draw
        cash+=change
        rows.append(dict(month=m.month,recurring_receipts=m.recurring_receipts,
            one_time_receipts=m.one_time_receipts,gross_receipts=gross,net_receipts=net,
            refunds=m.refunds,fees=m.fees,operating_cash_costs=m.operating_cash_costs,
            other_cash_costs=m.other_cash_costs,pre_tax_reserve_cash_surplus=pre_reserve,
            tax_reserve_transfer=m.tax_reserve_transfer,owner_draw=m.owner_draw,
            available_before_draw=available,cash_change=change,ending_operating_cash=cash,
            obligation_reserve=m.obligation_reserve,uncommitted_cash=cash-m.obligation_reserve))
    with closing(sqlite3.connect(":memory:")) as db:
        db.row_factory=sqlite3.Row
        db.executescript((ROOT/"technical/sql/009_finance.sql").read_text())
        db.executemany("INSERT INTO finance_months VALUES ("+",".join("?" for _ in rows[0])+")",[tuple(r.values()) for r in rows])
        totals=dict(db.execute("SELECT * FROM finance_totals").fetchone())
    return out|dict(status="scenario_for_owner_review",months=rows,totals=totals,opening_operating_cash=opening_operating_cash)

@dataclass(frozen=True)
class Stress:
    name:str
    recurring_bps:int
    one_time_bps:int
    refund_bps:int=0
    cost_increase_bps:int=0
    extra_cash_cost:int=0
    payout_delay_bps:int=0

def next_month(month):
    d=date.fromisoformat(month+"-01")
    i=d.year*12+d.month
    return f"{i//12:04d}-{i%12+1:02d}"

def mul(cents,bps): return (cents*bps+5000)//10000

def stress_report(template,opening_operating_cash,scenarios,*,synthetic=False):
    """Six-month stress, no assumed recovery of delayed payouts within horizon.
    All inputs hypothetical. Tax transfers held at template amount (not recalculated tax).
    """
    if synthetic is not True or not valid_months([template]) or not integer(opening_operating_cash):
        return {"status":"hold_missing_or_unreconciled_inputs","scenarios":[],"auto_action":False}
    if len({s.name for s in scenarios})!=len(scenarios) or any(
        not all(integer(v) for k,v in asdict(s).items() if k!="name")
        or any(v>10000 for v in (s.recurring_bps,s.one_time_bps,s.refund_bps,s.payout_delay_bps))
        for s in scenarios):
        return {"status":"hold_invalid_scenario","scenarios":[],"auto_action":False}
    results=[]
    d=date.fromisoformat(template.month+"-01")
    for s in scenarios:
        rows=[]
        for i in range(6):
            index=d.year*12+d.month-1+i
            month=f"{index//12:04d}-{index%12+1:02d}"
            r=mul(template.recurring_receipts,s.recurring_bps)
            o=mul(template.one_time_receipts,s.one_time_bps)
            refunds=template.refunds+mul(r+o,s.refund_bps)
            # Payout delay treated as unavailable cash, not as an expense or revenue loss.
            delayed=mul(r+o,s.payout_delay_bps)
            rows.append(Month(month,r,o,refunds,template.fees,
                template.operating_cash_costs+mul(template.operating_cash_costs,s.cost_increase_bps),
                template.other_cash_costs+s.extra_cash_cost+delayed,
                template.tax_reserve_transfer,template.owner_draw,template.obligation_reserve,True,True))
        report=cash_report(rows,opening_operating_cash,synthetic=True)
        results.append(dict(name=s.name,assumptions=asdict(s),report=report,
            minimum_uncommitted_cash=min(r["uncommitted_cash"] for r in report["months"]),
            delayed_payout_cash=sum(mul(m.recurring_receipts+m.one_time_receipts,s.payout_delay_bps) for m in rows)))
    return dict(status="scenario_for_owner_review",scenarios=results,auto_action=False,environment="synthetic",opening_operating_cash=opening_operating_cash,template=asdict(template))

def transition_review(history,stress,*,monthly_personal_need=None,business_reserve_floor=None,
                      personal_cash_reserve=None,personal_reserve_floor=None,
                      benefits_reviewed=False,tax_plan_reviewed=False,
                      capacity_verified=False,obligations_verified=False,
                      concentration_reviewed=False):
    """Conservative discussion gate, never employment advice or an automatic decision."""
    out=dict(environment="synthetic",auto_leave_employment=False,auto_spend=False)
    if history.get("status")!="scenario_for_owner_review" or stress.get("status")!="scenario_for_owner_review":
        return out|{"status":"hold_missing_reconciled_history_or_stress"}
    vals=(monthly_personal_need,business_reserve_floor,personal_cash_reserve,personal_reserve_floor)
    if not all(integer(v) for v in vals) or not monthly_personal_need or not business_reserve_floor or not personal_reserve_floor:
        return out|{"status":"hold_missing_personal_or_business_requirements"}
    if not all(v is True for v in (benefits_reviewed,tax_plan_reviewed,capacity_verified,obligations_verified,concentration_reviewed)):
        return out|{"status":"hold_unverified_transition_requirements"}
    rows=history["months"]
    if len(rows)<6:
        return out|{"status":"hold_insufficient_history"}
    recent=rows[-6:]
    if any(r["available_before_draw"]<monthly_personal_need for r in recent):
        return out|{"status":"hold_insufficient_consistent_owner_cash"}
    if recent[-1]["uncommitted_cash"]<business_reserve_floor or personal_cash_reserve<personal_reserve_floor:
        return out|{"status":"hold_reserve_shortfall"}
    if not stress["scenarios"] or any(len(s["report"]["months"])!=6 for s in stress["scenarios"]):
        return out|{"status":"hold_missing_stress_scenarios"}
    expected_start=next_month(recent[-1]["month"])
    if stress.get("opening_operating_cash")!=recent[-1]["ending_operating_cash"] or any(
        s["report"].get("opening_operating_cash")!=recent[-1]["ending_operating_cash"] or s["report"]["months"][0]["month"]!=expected_start
        for s in stress["scenarios"]):
        return out|{"status":"hold_stress_not_linked_to_history"}
    if any(r["obligation_reserve"]<recent[-1]["obligation_reserve"] for s in stress["scenarios"] for r in s["report"]["months"]):
        return out|{"status":"hold_stress_understates_obligations"}
    # Conservative baseline must not inflate recent receipts or suppress recent costs.
    template=stress.get("template")
    if not isinstance(template,dict):
        return out|{"status":"hold_unverified_stress_baseline"}
    try:
        t=Month(**template)
        expected=stress_report(t,recent[-1]["ending_operating_cash"],
            [Stress(**s["assumptions"]) for s in stress["scenarios"]],synthetic=True)
    except (TypeError,ValueError,KeyError,OverflowError):
        return out|{"status":"hold_unverified_stress_baseline"}
    if expected!=stress:
        return out|{"status":"hold_unverified_stress_baseline"}
    if any(template[k]>recent[-1][k] for k in ("recurring_receipts","one_time_receipts")) or any(
        template[k]<recent[-1][k] for k in ("refunds","fees","operating_cash_costs","other_cash_costs","tax_reserve_transfer")):
        return out|{"status":"hold_optimistic_stress_baseline"}
    if not any(a["recurring_bps"]<10000 or a["one_time_bps"]<10000 or a["refund_bps"]>0 or a["cost_increase_bps"]>0 or a["extra_cash_cost"]>0 or a["payout_delay_bps"]>0
        for a in (s["assumptions"] for s in stress["scenarios"])):
        return out|{"status":"hold_missing_downside_case"}
    # Confirm stress uses at least required personal draws, not unrealistically low drawings.
    if any(r["owner_draw"]<monthly_personal_need for s in stress["scenarios"] for r in s["report"]["months"]):
        return out|{"status":"hold_stress_understates_owner_need"}
    worst=min(s["minimum_uncommitted_cash"] for s in stress["scenarios"])
    if worst<business_reserve_floor:
        return out|{"status":"hold_downside_reserve_shortfall","worst_stress_uncommitted_cash":worst}
    return out|dict(status="transition_discussion_candidate_only",
        six_month_median_available_before_draw=median(r["available_before_draw"] for r in recent),
        worst_stress_uncommitted_cash=worst)

def demo():
    # Fictional data, not a forecast, actual earnings, tax rate or personal budget.
    rows=[Month(f"2026-{i:02d}",650000,350000,20000,30000,200000,50000,150000,350000,100000,True,True) for i in range(1,7)]
    history=cash_report(rows,1200000,synthetic=True)
    opening=history["months"][-1]["ending_operating_cash"]
    stress=stress_report(Month(**(asdict(rows[-1])|{"month":next_month(rows[-1].month)})),opening,[Stress("base",10000,10000),
        Stress("lower_demand",8500,6000,200,1000),Stress("payout_delay",9000,8000,200,1000,25000,1500)],synthetic=True)
    review=transition_review(history,stress,monthly_personal_need=350000,business_reserve_floor=900000,
        personal_cash_reserve=1800000,personal_reserve_floor=1800000,benefits_reviewed=True,tax_plan_reviewed=True,
        capacity_verified=True,obligations_verified=True,concentration_reviewed=True)
    return dict(environment="synthetic",history=history,stress=stress,transition=review,
                actual_profit=None,actual_tax_liability=None,actual_owner_take_home=None)

if __name__=="__main__":
    print(json.dumps(demo(),indent=2))
