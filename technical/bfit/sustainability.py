"""Synthetic subscription economics and 13-week cash scenarios. No live actions."""
from dataclasses import dataclass, fields, replace
from contextlib import closing
from datetime import date, timedelta
import json
import sqlite3


def uint(value, maximum=10**12):
    return type(value) is int and 0 <= value <= maximum


def mul(cents, bps):
    return (cents * bps + 5000) // 10000


def hold(reason):
    return dict(environment="synthetic", status="hold", reason=reason, auto_action=False)


@dataclass(frozen=True)
class Segment:
    key: str
    accounts: int  # full-month billed accounts, not unique athletes
    new_accounts: int  # subset of accounts
    monthly_price: int
    fee_bps: int
    fee_per_account: int
    infra_per_account: int
    support_minutes: int
    onboarding_minutes: int
    acquisition_cash_per_new: int
    refunds: int


def portfolio(segments, *, shared_cash_cost, shared_minutes, available_minutes,
              labor_hourly_cents, synthetic=False):
    """One comparable month, USD cents. Shared costs deducted exactly once.
    No churn or proration inferred; use independently supplied full-month counts.
    Labor is imputed, not a cash expense. Do not include it again in shared cash cost.
    """
    if synthetic is not True or not all(uint(x) for x in (shared_cash_cost,
            shared_minutes, available_minutes, labor_hourly_cents)) or not labor_hourly_cents or not available_minutes:
        return hold("invalid_or_missing_portfolio_inputs")
    if not isinstance(segments, (list, tuple)) or not segments or len(segments)>100:
        return hold("missing_or_excess_segments")
    keys = set()
    rows = []
    for s in segments:
        if not isinstance(s, Segment) or not isinstance(s.key,str) or not s.key.strip() or s.key in keys:
            return hold("duplicate_or_invalid_segment")
        keys.add(s.key)
        if not all(uint(getattr(s,f.name),10**7) for f in fields(s) if f.name != "key") or s.accounts>100000 or s.new_accounts>s.accounts or s.fee_bps>10000:
            return hold("invalid_segment_inputs")
        revenue = s.accounts*s.monthly_price
        if s.refunds>revenue:
            return hold("refunds_exceed_modeled_receipts")
        fees = s.accounts*(mul(s.monthly_price,s.fee_bps)+s.fee_per_account)
        cash_cost = fees+s.accounts*s.infra_per_account+s.new_accounts*s.acquisition_cash_per_new+s.refunds
        minutes = s.accounts*s.support_minutes+s.new_accounts*s.onboarding_minutes
        labor = (minutes*labor_hourly_cents+30)//60
        if max(revenue,cash_cost,minutes,labor)>10**15:
            return hold("numeric_limit")
        rows.append(dict(key=s.key,revenue=revenue,direct_cash_cost=cash_cost,minutes=minutes,labor=labor,
                         direct_contribution=revenue-cash_cost-labor))
    with closing(sqlite3.connect(":memory:")) as db:
        db.row_factory=sqlite3.Row
        db.execute("CREATE TABLE segments (key TEXT PRIMARY KEY, revenue INTEGER, direct_cash_cost INTEGER, minutes INTEGER, labor INTEGER, direct_contribution INTEGER)")
        db.executemany("INSERT INTO segments VALUES (?,?,?,?,?,?)",[tuple(r.values()) for r in rows])
        totals=dict(db.execute("SELECT SUM(revenue) AS revenue,SUM(direct_cash_cost) AS direct_cash_cost,SUM(minutes) AS minutes,SUM(labor) AS labor,SUM(direct_contribution) AS direct_contribution FROM segments").fetchone())
    shared_labor=(shared_minutes*labor_hourly_cents+30)//60
    minutes=totals["minutes"]+shared_minutes
    cash_surplus=totals["revenue"]-totals["direct_cash_cost"]-shared_cash_cost
    economic_surplus=cash_surplus-totals["labor"]-shared_labor
    flags=[]
    if minutes>available_minutes: flags.append("capacity_exceeded")
    if economic_surplus<=0: flags.append("nonpositive_economic_surplus")
    if any(r["direct_contribution"]<0 for r in rows): flags.append("negative_segment_contribution")
    return dict(environment="synthetic",status="hold_expansion" if flags else "scenario_for_owner_review",
                auto_action=False,segments=rows,totals=totals,shared_cash_cost=shared_cash_cost,
                shared_labor=shared_labor,total_minutes=minutes,remaining_minutes=available_minutes-minutes,
                cash_surplus=cash_surplus,economic_surplus=economic_surplus,flags=flags)


@dataclass(frozen=True)
class Week:
    start: str  # Monday ISO date
    cleared_receipts: int  # tax excluded, gross before fees recorded below
    refunds: int
    fees: int
    operating_cost: int
    tax_transfer: int
    owner_draw: int
    obligation_reserve: int  # ending stock, not expense


def liquidity(weeks, *, opening_operating_cash, opening_obligation_reserve,
              reserve_floor, synthetic=False):
    """13 dated weeks. Receipt timing explicit; no automatic payout-delay recovery.
    Opening operating cash excludes segregated tax balances; no double-count of fees.
    Weekly closing cash only, not daily/intraday solvency; no borrowing assumption.
    """
    if synthetic is not True or not all(uint(v) for v in (opening_operating_cash,opening_obligation_reserve,reserve_floor)) or not reserve_floor:
        return hold("invalid_or_missing_cash_inputs")
    if not isinstance(weeks,(list,tuple)) or len(weeks)!=13:
        return hold("requires_13_consecutive_weeks")
    prev=None
    cash=opening_operating_cash
    rows=[]
    for w in weeks:
        if not isinstance(w,Week) or not all(uint(getattr(w,f.name)) for f in fields(w) if f.name!="start"):
            return hold("invalid_week_inputs")
        try: d=date.fromisoformat(w.start)
        except (ValueError,TypeError): return hold("invalid_week_date")
        if d.isoformat()!=w.start or d.weekday()!=0 or (prev is not None and (d-prev).days!=7):
            return hold("requires_consecutive_mondays")
        prev=d
        change=w.cleared_receipts-w.refunds-w.fees-w.operating_cost-w.tax_transfer-w.owner_draw
        cash+=change
        rows.append(dict(start=w.start,cash_change=change,ending_operating_cash=cash,
                         obligation_reserve=w.obligation_reserve,uncommitted_cash=cash-w.obligation_reserve))
    opening_free=opening_operating_cash-opening_obligation_reserve
    minimum=min([opening_free]+[r["uncommitted_cash"] for r in rows])
    first="opening" if opening_free<reserve_floor else next((r["start"] for r in rows if r["uncommitted_cash"]<reserve_floor),None)
    return dict(environment="synthetic",status="hold_discretionary_expansion" if first is not None else "scenario_for_owner_review",
                auto_action=False,weeks=rows,minimum_uncommitted_cash=minimum,first_floor_breach=first,
                reserve_shortfall=max(0,reserve_floor-minimum))


def replacement_need(accounts, churn_bps, *, synthetic=False):
    """Ceiling of modeled replacements, not a forecast of discrete churn."""
    if synthetic is not True or not uint(accounts,1000000) or not uint(churn_bps,10000):
        return hold("invalid_churn_inputs")
    return dict(environment="synthetic",status="scenario_for_owner_review",auto_action=False,
                replacement_accounts=(accounts*churn_bps+9999)//10000)


def demo():
    segments=[Segment("coach",200,10,3500,360,30,300,10,30,500,0),
              Segment("school",20,1,25000,360,30,3500,90,180,2000,0)]
    p=dict(shared_cash_cost=50000,shared_minutes=2400,available_minutes=9600,labor_hourly_cents=4000,synthetic=True)
    weeks=[Week((date(2027,1,4)+timedelta(weeks=i)).isoformat(),300000,10000,10000,120000,40000,100000,100000) for i in range(13)]
    c=dict(opening_operating_cash=1200000,opening_obligation_reserve=100000,reserve_floor=600000,synthetic=True)
    delayed=[replace(w,cleared_receipts=0 if i==0 else (w.cleared_receipts+weeks[0].cleared_receipts if i==1 else w.cleared_receipts)) for i,w in enumerate(weeks)]
    combined=[replace(w,cleared_receipts=mul(w.cleared_receipts,7000),operating_cost=mul(w.operating_cost,12500)) for w in delayed]
    return dict(environment="synthetic",base=portfolio(segments,**p),support_shock=portfolio([replace(s,support_minutes=s.support_minutes*2) for s in segments],**p),
                cash_base=liquidity(weeks,**c),cash_delayed=liquidity(delayed,**c),cash_combined=liquidity(combined,**c),
                churn=replacement_need(200,500,synthetic=True),actual_metrics=None)


if __name__=="__main__":
    print(json.dumps(demo(),indent=2))
