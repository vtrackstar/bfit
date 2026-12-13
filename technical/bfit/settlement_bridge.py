"""Read-only fictional settlement-to-cleared-cash crosswalk, USD cents.
Not a Stripe API adapter. No real identifiers, records, or payment actions.
"""
from dataclasses import dataclass
from datetime import date
from collections import defaultdict
from .cash_calendar import Event
from .sustainability import uint


@dataclass(frozen=True)
class Item:
    key: str
    payout: str
    kind: str  # recurring, one_time, refund, fee
    cents: int
    event_day: str
    currency: str = 'USD'
    sales_tax: int = 0


@dataclass(frozen=True)
class Payout:
    key: str
    net: int
    initiated_day: str
    currency: str = 'USD'


@dataclass(frozen=True)
class BankCredit:
    key: str
    payout: str
    cleared_day: str
    cents: int
    currency: str = 'USD'


def reconcile(items, payouts, credits, *, complete=False, synthetic=False):
    """Closed, fully settled subset only; one credit per payout, no pending items.
    All gross/refund/fee components get the independently confirmed bank date.
    Sales tax, disputes, negative payouts, FX and adjustments deliberately hold.
    No assumption that this subset represents all operating cash or earned revenue.
    """
    def hold(reason):
        return dict(status='hold', reason=reason, environment='synthetic', auto_action=False)
    def key(v):
        return isinstance(v,str) and v.startswith('synthetic-') and 10<len(v)<=70
    def day(v):
        try: return isinstance(v,str) and date.fromisoformat(v).isoformat()==v
        except (TypeError,ValueError): return False
    if synthetic is not True or complete is not True:
        return hold('unverified_or_live')
    if not all(isinstance(x,tuple) and len(x)<=100000 for x in (items,payouts,credits)) or not items or not payouts or not credits:
        return hold('invalid_or_empty_scope')
    ps={}; bs={}; seen=set(); groups=defaultdict(list)
    for p in payouts:
        if not isinstance(p,Payout) or not key(p.key) or p.key in ps or not uint(p.net) or not p.net or not day(p.initiated_day) or p.currency!='USD':
            return hold('invalid_or_duplicate_payout')
        ps[p.key]=p
    for b in credits:
        if not isinstance(b,BankCredit) or not key(b.key) or b.key in seen or not key(b.payout) or b.payout not in ps or b.payout in bs or not day(b.cleared_day) or not uint(b.cents) or not b.cents or b.currency!='USD':
            return hold('invalid_or_duplicate_bank_credit')
        seen.add(b.key); bs[b.payout]=b
        if b.cleared_day<ps[b.payout].initiated_day or b.cents!=ps[b.payout].net:
            return hold('bank_payout_mismatch')
    seen=set()
    for i in items:
        if not isinstance(i,Item) or not key(i.key) or i.key in seen or not key(i.payout) or i.payout not in ps or i.kind not in ('recurring','one_time','refund','fee') or not uint(i.cents) or not i.cents or not day(i.event_day) or i.currency!='USD' or type(i.sales_tax) is not int or i.sales_tax!=0:
            return hold('unsupported_or_duplicate_item')
        if i.event_day>ps[i.payout].initiated_day: return hold('item_after_payout')
        seen.add(i.key); groups[i.payout].append(i)
    if set(ps)!=set(bs) or set(ps)!=set(groups): return hold('unmatched_payout')
    events=[]; summary=[]
    for k,p in sorted(ps.items()):
        b=bs[k]; a=dict.fromkeys(('recurring','one_time','refund','fee'),0)
        for i in groups[k]: a[i.kind]+=i.cents
        net=a['recurring']+a['one_time']-a['refund']-a['fee']
        if net!=p.net: return hold('component_payout_mismatch')
        events.extend(Event(i.key,b.cleared_day,i.kind,i.cents) for i in groups[k])
        summary.append(dict(payout=k,cleared_day=b.cleared_day,**a,net=net))
    return dict(status='matched_settlements',environment='synthetic',auto_action=False,
                events=tuple(sorted(events,key=lambda e:(e.day,e.key))),settlements=summary,
                gross=sum(s['recurring']+s['one_time'] for s in summary),
                net=sum(s['net'] for s in summary),actual_metrics=None)
