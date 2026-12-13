"""Synthetic evidence reporting and exact dated/monthly comparison; no live actions."""
from datetime import date, timedelta
from .cash_calendar import Event, DayClose, reconcile
from .continuity import Evidence, tabletop, restore_drill, REQUIRED


def compare_months(calendar, monthly, first_month, *, synthetic=False):
    """Compare full calendar months only; require explicit start month and same scenario.
    Caller must establish same scope, source and basis; this is not a source matcher.
    Partial months excluded, no allocation or guessed dates, no automatic action.
    """
    def hold(reason):
        return dict(status='hold', reason=reason, auto_action=False, environment='synthetic')
    if synthetic is not True or not all(isinstance(r, dict) and r.get('environment')=='synthetic' and r.get('auto_action') is False for r in (calendar, monthly)):
        return hold('invalid_or_live')
    if calendar.get('status') not in ('scenario_only','hold_expansion') or monthly.get('status') not in ('scenario_for_owner_review','hold_expansion'):
        return hold('unqualified_input')
    try:
        start=date.fromisoformat(first_month+'-01')
        if start.strftime('%Y-%m')!=first_month: return hold('invalid_start_month')
        rows=monthly['months']; buckets=calendar['monthly']
        if len(rows)!=12 or [r['month'] for r in rows]!=list(range(1,13)):
            return hold('invalid_monthly_sequence')
        dates=[m['month'] for m in buckets]
        if len(dates)!=len(set(dates)) or dates!=sorted(dates): return hold('invalid_calendar_sequence')
        matches=[]; excluded=[]; mismatches=[]
        for m in buckets:
            if m['complete_month'] is not True:
                excluded.append(m['month']); continue
            d=date.fromisoformat(m['month']+'-01'); idx=(d.year-start.year)*12+d.month-start.month
            if not 0<=idx<12: return hold('month_outside_model')
            r=rows[idx]
            pre=m['recurring']+m['one_time']-sum(m[k] for k in ('refund','fee','operating'))
            expected=dict(receipts=m['recurring']+m['one_time'],pre_tax_cash=pre,tax_transfer=m['tax'],draw=m['draw'],closing_cash=m['closing_cash'],obligation_stock=m['stock'],free_cash=m['free'])
            fields=[k for k,v in expected.items() if type(v) is not int or type(r[k]) is not int or r[k]!=v]
            if r['closing_cash']-r['pre_tax_cash']+r['tax_transfer']+r['draw']!=m['opening_cash']: fields.append('opening_cash')
            if fields: mismatches.append(dict(month=m['month'],fields=fields))
            else: matches.append(m['month'])
        if not matches and not mismatches: return hold('no_complete_month')
    except (KeyError,TypeError,ValueError,IndexError,AttributeError):
        return hold('invalid_report_fields')
    return dict(status='hold_mismatch' if mismatches else 'matched_complete_months',environment='synthetic',auto_action=False,matched=matches,excluded_partial=excluded,mismatches=mismatches)


def demo():
    """Independent fictional daily balance milestones, plus isolated continuity checks."""
    start=date(2027,1,4)
    events=(Event('synthetic-cost','2027-01-04','operating',4000),Event('synthetic-receipt','2027-01-08','recurring',5000))
    closes=tuple(DayClose((start+timedelta(days=i)).isoformat(),6000 if i<4 else 11000,1000) for i in range(91))
    r=reconcile(start.isoformat(),events,closes,opening_cash=10000,opening_stock=1000,floor=8000,synthetic=True)
    checks=[tabletop(Evidence(k),rto=60,rpo=10,synthetic=True) for k in REQUIRED]
    clean=restore_drill(synthetic=True); corrupt=restore_drill(corrupt=True,synthetic=True)
    return dict(environment='synthetic',auto_action=False,actual_metrics=None,
                cash=dict(status=r['status'],minimum_daily=r['minimum_daily_free'],minimum_weekly=r['weekly']['minimum_uncommitted_cash'],first_daily=r['first_daily_breach'],first_weekly=r['weekly']['first_floor_breach'],ending_cash=r['ending_cash'],floor=8000),
                tabletop=checks,restore=clean,corrupt=corrupt,production_qualified=False)
