"""Synthetic descriptive PRS research helpers; never clearance or injury prediction."""
from dataclasses import dataclass
from datetime import date, timedelta
from statistics import median

VERSION = 'wellness-research-v2'


def hold(reason):
    return dict(status='hold', reason=reason, environment='synthetic', auto_action=False)


def day(v):
    try:
        d=date.fromisoformat(v)
        return d if d.isoformat()==v else None
    except (ValueError, TypeError):
        return None


def identifier(v):
    return isinstance(v,str) and v.startswith('synthetic-') and 10<len(v)<=100


@dataclass(frozen=True)
class CheckIn:
    athlete: str
    day: str  # already resolved local day; no timezone conversion here
    version: str
    ratings: tuple  # four 1..5 favorable-oriented ratings or None
    concern: bool = False


def valid(c):
    return (isinstance(c,CheckIn) and identifier(c.athlete) and day(c.day) is not None
            and isinstance(c.version,str) and bool(c.version) and isinstance(c.ratings,tuple)
            and len(c.ratings)==4 and all(v is None or (type(v) is int and 1<=v<=5) for v in c.ratings)
            and type(c.concern) is bool)


def score(c):
    if c.version != VERSION or None in c.ratings: return None
    return 25*(sum(c.ratings)-4)/4


def describe(current, history, *, synthetic=False):
    """One athlete's already-reviewed daily snapshots. Conflicting duplicates hold.
    History is supplied as-of; revisions, access and actual timestamps are upstream requirements.
    """
    if synthetic is not True or not valid(current) or not isinstance(history,(list,tuple)) or len(history)>10000:
        return hold('invalid_or_live_input')
    if current.version!=VERSION: return hold('unsupported_current_version')|{'private_followup_requested':current.concern}
    today=day(current.day); snapshots={}
    for c in history:
        if not valid(c) or c.athlete!=current.athlete:
            return hold('invalid_or_mixed_athlete_history')|{'private_followup_requested':current.concern}
        d=day(c.day)
        if d>=today or d<today-timedelta(days=28) or c.version!=VERSION: continue
        if d in snapshots and snapshots[d]!=c:
            return hold('conflicting_daily_snapshots')|{'private_followup_requested':current.concern}
        snapshots[d]=c
    observations=[score(c) for c in snapshots.values() if score(c) is not None]
    n=len(observations); reference=median(observations) if n>=14 else None
    value=score(current)
    return dict(status='descriptive_research_only',environment='synthetic',auto_action=False,
                index=value,domains=current.ratings,prior_valid_days=n,prior_coverage=n/28,
                prior_median=reference,delta=value-reference if value is not None and reference is not None else None,
                private_followup_requested=current.concern,automatic_clearance=False)


@dataclass(frozen=True)
class Session:
    key: str
    athlete: str
    day: str
    start_minute: int  # local minute of day, same-day sessions only in prototype
    duration: int  # actual duration minutes; no planned duration substituted
    rpe: int | None


def daily_load(athlete, local_day, sessions, *, coverage, synthetic=False):
    """Recorded sRPE load only. Coverage is explicit, never inferred from empty rows."""
    if synthetic is not True or not identifier(athlete) or day(local_day) is None or coverage not in ('complete','partial','unknown','rest') or not isinstance(sessions,(list,tuple)) or len(sessions)>10000:
        return hold('invalid_or_live_load_inputs')
    unique={}
    for s in sessions:
        if not isinstance(s,Session) or not identifier(s.key) or s.athlete!=athlete or s.day!=local_day or type(s.start_minute) is not int or type(s.duration) is not int or not 0<=s.start_minute<1440 or not 1<=s.duration<=1440-s.start_minute or (s.rpe is not None and (type(s.rpe) is not int or not 0<=s.rpe<=10)):
            return hold('invalid_or_mixed_session')
        if s.key in unique and unique[s.key]!=s: return hold('conflicting_session_replay')
        unique[s.key]=s
    ordered=sorted(unique.values(),key=lambda s:s.start_minute)
    if any(a.start_minute+a.duration>b.start_minute for a,b in zip(ordered,ordered[1:])):
        return hold('overlapping_sessions')
    if coverage=='rest' and ordered: return hold('rest_conflicts_with_actuals')
    known=[s for s in ordered if s.rpe is not None]
    full=(coverage=='rest' or (coverage=='complete' and bool(ordered) and len(known)==len(ordered)))
    total=sum(s.duration*s.rpe for s in known)
    return dict(status='descriptive_research_only',environment='synthetic',auto_action=False,
                recorded_load=total if known or coverage=='rest' else None,
                complete_daily_load=total if full else None,recorded_minutes=sum(s.duration for s in ordered),
                known_rpe_sessions=len(known),sessions=len(ordered),coverage=coverage)
