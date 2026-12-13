"""Synthetic recurring revenue bridge and renewal stress; no billing or live actions."""
from dataclasses import dataclass
from fractions import Fraction
from collections import defaultdict


def valid_int(v, lo=0, hi=10**9):
    return type(v) is int and lo <= v <= hi


def hold(reason):
    return dict(status='hold', reason=reason, environment='synthetic', auto_action=False)


@dataclass(frozen=True)
class Account:
    key: str
    segment: str
    mrr: int  # approved normalized monthly equivalent cents, not collections


@dataclass(frozen=True)
class Change:
    key: str
    kind: str  # new, reactivate, churn, expand, contract
    mrr: int  # resulting equivalent, zero only for churn
    segment: str


def label(v):
    return isinstance(v, str) and 0 < len(v) <= 100


def bridge(opening, inactive, changes, *, complete=False, synthetic=False):
    """Single closed month; exactly one net transition per account. Not a cash ledger."""
    if synthetic is not True or complete is not True:
        return hold('incomplete_or_live')
    if not all(isinstance(x, (list, tuple)) and len(x) <= 100000 for x in (opening, inactive, changes)):
        return hold('invalid_scope')
    all_accounts = list(opening) + list(inactive)
    if any(not isinstance(a, Account) or not label(a.key) or not label(a.segment) or not valid_int(a.mrr, 1) for a in all_accounts):
        return hold('invalid_account')
    if len({a.key for a in all_accounts}) != len(all_accounts):
        return hold('duplicate_account')
    active = {a.key: a for a in opening}
    dormant = {a.key: a for a in inactive}
    start = dict(active)
    seen = set()
    movement = dict.fromkeys(('new', 'reactivate', 'churn', 'expand', 'contract'), 0)
    count = dict.fromkeys(movement, 0)
    for c in changes:
        if not isinstance(c, Change) or not label(c.key) or not label(c.segment) or not label(c.kind) or c.kind not in movement or not valid_int(c.mrr) or c.key in seen:
            return hold('invalid_or_multiple_changes')
        seen.add(c.key)
        old = active.get(c.key)
        if c.kind in ('new', 'reactivate'):
            if old or not c.mrr or (c.kind == 'new' and c.key in dormant) or (c.kind == 'reactivate' and (c.key not in dormant or dormant[c.key].segment != c.segment)):
                return hold('invalid_activation')
            movement[c.kind] += c.mrr
            active[c.key] = Account(c.key, c.segment, c.mrr)
            dormant.pop(c.key, None)
        else:
            if old is None or old.segment != c.segment:
                return hold('invalid_existing_account')
            if c.kind == 'churn':
                if c.mrr: return hold('invalid_churn')
                movement['churn'] += old.mrr
                dormant[c.key] = active.pop(c.key)
            else:
                if not c.mrr or (c.kind == 'expand' and c.mrr <= old.mrr) or (c.kind == 'contract' and c.mrr >= old.mrr):
                    return hold('invalid_rate_movement')
                movement[c.kind] += abs(c.mrr-old.mrr)
                active[c.key] = Account(c.key, c.segment, c.mrr)
        count[c.kind] += 1
    begin = sum(a.mrr for a in start.values())
    end = sum(a.mrr for a in active.values())
    if end != begin+movement['new']+movement['reactivate']+movement['expand']-movement['contract']-movement['churn']:
        return hold('bridge_mismatch')
    by_segment = defaultdict(int)
    for a in active.values(): by_segment[a.segment] += a.mrr
    return dict(status='scenario_for_owner_review', environment='synthetic', auto_action=False,
                opening_mrr=begin, closing_mrr=end, movement=movement, counts=count,
                opening_accounts=len(start), closing_accounts=len(active),
                gross_revenue_retention=(begin-movement['churn']-movement['contract'])/begin if begin else None,
                net_revenue_retention=(begin-movement['churn']-movement['contract']+movement['expand'])/begin if begin else None,
                logo_retention=(len(start)-count['churn'])/len(start) if start else None,
                largest_account_share=max((a.mrr for a in active.values()), default=0)/end if end else None,
                segment_mrr=dict(by_segment), active=tuple(active.values()), inactive=tuple(dormant.values()))


@dataclass(frozen=True)
class Cohort:
    key: str
    accounts: int
    mrr: int
    term: int  # months between renewal opportunities; 1 monthly, 12 annual
    due: int  # first renewal month, 1..term
    renewal_bps: int
    support_minutes: int


def forecast(cohorts, *, capacity, other_minutes, synthetic=False):
    """12 months of expected renewal survival, no acquisitions, billing or cash forecast.
    Fractional counts are expectations, not observed accounts or admission capacity.
    """
    if synthetic is not True or not isinstance(cohorts,(list,tuple)) or not cohorts or len(cohorts)>1000 or not valid_int(capacity,1) or not valid_int(other_minutes):
        return hold('invalid_forecast_inputs')
    keys=set()
    for c in cohorts:
        if not isinstance(c,Cohort) or not label(c.key) or c.key in keys or not all(valid_int(v) for v in (c.accounts,c.mrr,c.term,c.due,c.renewal_bps,c.support_minutes)) or not c.mrr or not 1<=c.due<=c.term<=12 or c.renewal_bps>10000:
            return hold('invalid_cohort')
        keys.add(c.key)
    rows=[]; remaining=[Fraction(c.accounts) for c in cohorts]
    peak_upper=other_minutes+sum(c.accounts*c.support_minutes for c in cohorts)
    for m in range(1,13):
        due=Fraction(0); lost=Fraction(0)
        for i,c in enumerate(cohorts):
            if m>=c.due and (m-c.due)%c.term==0:
                due+=remaining[i]
                drop=remaining[i]*Fraction(10000-c.renewal_bps,10000)
                lost+=drop; remaining[i]-=drop
        rows.append(dict(month=m,expected_accounts=float(sum(remaining)),expected_due=float(due),expected_lost=float(lost),
                         expected_mrr=float(sum(n*c.mrr for n,c in zip(remaining,cohorts))),
                         expected_support_minutes=float(other_minutes+sum(n*c.support_minutes for n,c in zip(remaining,cohorts)))))
    return dict(status='hold_expansion' if peak_upper>capacity else 'scenario_for_owner_review',environment='synthetic',auto_action=False,
                months=rows,peak_no_churn_minutes=peak_upper,remaining_no_churn_minutes=capacity-peak_upper)
