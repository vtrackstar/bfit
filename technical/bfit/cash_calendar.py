"""Synthetic dated cash reconciliation. No bank connection or payment actions."""
from dataclasses import dataclass
from datetime import date, timedelta
from collections import defaultdict
from .sustainability import Week, liquidity, uint

KINDS = ('recurring','one_time','refund','fee','operating','tax','draw')

@dataclass(frozen=True)
class Event:
    key: str
    day: str
    kind: str
    cents: int

@dataclass(frozen=True)
class DayClose:
    day: str
    bank_cash: int  # signed synthetic independent end-of-day operating balance
    obligation_stock: int  # restricted stock, not a new cash expense


def reconcile(start, events, closes, *, opening_cash, opening_stock, floor, synthetic=False):
    """91 complete calendar days from Monday. All movements are cleared, gross before separately listed fees.
    No sales tax, financing, reversals or transfers back from tax account in this schema.
    Daily close is not intraday solvency. Monthly buckets at edges can be partial.
    """
    def hold(reason): return dict(status='hold',reason=reason,environment='synthetic',auto_action=False)
    def parse(x):
        try:
            d=date.fromisoformat(x)
            return d if d.isoformat()==x else None
        except (ValueError,TypeError): return None
    d=parse(start)
    if synthetic is not True or d is None or d.weekday()!=0 or d.year>9998 or not all(uint(x) for x in (opening_cash,opening_stock,floor)) or not floor:
        return hold('invalid_or_live')
    if not isinstance(events,tuple) or len(events)>100000 or not isinstance(closes,tuple) or len(closes)!=91:
        return hold('incomplete_calendar')
    dates=[(d+timedelta(days=i)).isoformat() for i in range(91)]
    dayset=set(dates); seen=set(); amounts=defaultdict(lambda:dict.fromkeys(KINDS,0))
    for e in events:
        if not isinstance(e,Event) or not isinstance(e.key,str) or not e.key.startswith('synthetic-') or len(e.key)>100 or e.key in seen or e.day not in dayset or e.kind not in KINDS or not uint(e.cents) or not e.cents:
            return hold('invalid_or_duplicate_event')
        seen.add(e.key); amounts[e.day][e.kind]+=e.cents
    cash=opening_cash; daily=[]; months={}; first='opening' if cash-opening_stock<floor else None
    for day,close in zip(dates,closes):
        if not isinstance(close,DayClose) or close.day!=day or type(close.bank_cash) is not int or not uint(close.obligation_stock): return hold('invalid_daily_close')
        a=amounts[day]; change=a['recurring']+a['one_time']-sum(a[k] for k in KINDS[2:]); cash+=change
        if cash!=close.bank_cash: return hold('bank_mismatch:'+day)
        free=cash-close.obligation_stock
        if first is None and free<floor: first=day
        daily.append(dict(day=day,**a,cash_change=change,closing_cash=cash,stock=close.obligation_stock,free=free))
        key=day[:7]; m=months.setdefault(key,dict(month=key,first_day=day,days=0,opening_cash=cash-change,**dict.fromkeys(KINDS,0)))
        m['days']+=1; m['last_day']=day; m['closing_cash']=cash; m['stock']=close.obligation_stock; m['free']=free
        for k in KINDS: m[k]+=a[k]
    weeks=[]
    for i in range(0,91,7):
        rows=daily[i:i+7]; total=lambda k:sum(r[k] for r in rows)
        weeks.append(Week(rows[0]['day'],total('recurring')+total('one_time'),total('refund'),total('fee'),total('operating'),total('tax'),total('draw'),rows[-1]['stock']))
    weekly=liquidity(weeks,opening_operating_cash=opening_cash,opening_obligation_reserve=opening_stock,reserve_floor=floor,synthetic=True)
    if len(weekly.get('weeks',[]))!=13 or any(w['ending_operating_cash']!=daily[i*7+6]['closing_cash'] for i,w in enumerate(weekly['weeks'])):
        return hold('weekly_mismatch')
    for m in months.values():
        end=parse(m['last_day']); m['complete_month']=m['first_day'].endswith('-01') and (end+timedelta(days=1)).day==1
        if m['closing_cash']!=m['opening_cash']+m['recurring']+m['one_time']-sum(m[k] for k in KINDS[2:]): return hold('monthly_mismatch')
    minimum=min([opening_cash-opening_stock]+[r['free'] for r in daily])
    return dict(status='hold_expansion' if first is not None else 'scenario_only',environment='synthetic',auto_action=False,daily=daily,monthly=list(months.values()),weekly=weekly,minimum_daily_free=minimum,first_daily_breach=first,ending_cash=cash)
