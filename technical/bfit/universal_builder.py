"""All modality validation adapters and a synthetic manual-first program assembly contract."""
from dataclasses import dataclass,asdict
from contextlib import closing
from html import escape
import json
from .core import readiness
from .programming import library,digest
from .training_data import MEASURES,POPULATIONS,ROLES
from .coach_registry import database,register,fixture,rule_review,nonblank
from .pricing import integer

# Each adapter accepts only its declared measures; shared units do not establish interchangeable physiological exposure.
MODALITIES={
 "strength":{"strength_direct_sets"}, "hypertrophy":{"hypertrophy_direct_sets"},
 "mobility":{"mobility_active","mobility_static"}, "conditioning":{"aerobic_qualifying_time","conditioning_work","conditioning_rest"},
 "power":{"power_repetitions","throw_repetitions"}, "speed":{"acceleration_distance","max_velocity_fast_zone","sprint_run_in"},
 "plyometrics":{"plyometric_contacts"}, "agility":{"braking_trials","planned_cuts","reactive_agility"},
 "isometrics":{"isometric_sets","isometric_hold"}, "skill":{"skill_practice"},
 "carries":{"carry_distance","carry_duration"}
}
# Sport, wellness, concurrent are combination contexts, not separate dose units.
CONTEXTS=("general_wellness","sport_performance","concurrent","single_quality")

@dataclass(frozen=True)
class Session:
    session_id:str
    week:int
    day:int
    modality:str
    role:str
    measures:dict # coach-entered amount, never generated
    context:str
    work_seconds:int
    rest_seconds:int
    setup_seconds:int
    equipment:tuple
    decision_id:str
    decision_version:str
    exercise_id:str|None=None
    exercise_hash:str|None=None
    effort:str=""
    rationale:str=""

def normalize_intake(raw):
    """Explicit fictional normalized fields, not live Forms mapping or eligibility assessment."""
    required={"case_id","intake_version","population","goal","phase","safety","weeks","day_minutes","equipment","context","external_reviewed","scope_reviewed","synthetic"}
    if not isinstance(raw,dict) or set(raw)!=required or raw["synthetic"] is not True:
        return None
    if not all(nonblank(raw[k]) for k in ("case_id","intake_version","goal")) or not raw["case_id"].startswith("SYN-"):return None
    if raw["population"] not in POPULATIONS or raw["context"] not in CONTEXTS or not integer(raw["weeks"],1) or raw["weeks"]>52:return None
    # Competitive-athlete fixtures require explicit phase context; do not infer a phase from the goal.
    if raw["population"]=="competitive_athlete" and not nonblank(raw["phase"]):return None
    if not isinstance(raw["day_minutes"],(tuple,list)) or len(raw["day_minutes"])!=7 or not all(integer(n) and n<=1440 for n in raw["day_minutes"]):return None
    if not isinstance(raw["equipment"],(tuple,list)) or not all(nonblank(v) for v in raw["equipment"]):return None
    # External workload and scope review are mandatory explicit inputs, not derived from available minutes.
    if raw["external_reviewed"] is not True or raw["scope_reviewed"] is not True:return None
    return dict(raw)

def assemble(db,raw,sessions,*,suitability="unknown",payment_verified=False,intake_accepted=False,
             plan_version="v1",cross_quality_reviewed=False):
    out=dict(environment="synthetic",owner_approved=False,delivery_enabled=False,auto_progress=False,plan=None)
    # Safety priority even on otherwise incomplete fictional intake.
    safety=raw.get("safety") if isinstance(raw,dict) else None
    if not isinstance(safety,str) or safety!="normal":
        return out|{"status":{"urgent":"urgent_stop_and_emergency_guidance","pain":"stop_and_hcp_review","uncertain":"stop_and_hcp_review"}.get(safety if isinstance(safety,str) else None,"hold_safety_or_recovery")}
    c=normalize_intake(raw)
    if not c or not nonblank(plan_version):return out|{"status":"hold_invalid_or_incomplete_intake"}
    g=readiness(suitability=suitability,payment_verified=payment_verified,intake_accepted=intake_accepted,intake_version=c["intake_version"],approved_version=None,owner_approved=False)
    if g["stage"]!="hold_approval":return out|{"status":g["stage"]}
    # Concurrent qualities require a separately reviewed combination; independent adapter validity is insufficient.
    if cross_quality_reviewed is not True:return out|{"status":"hold_concurrent_work_review"}
    # Unique session identities prevent duplicated input from being counted as distinct sessions.
    if not sessions or len({s.session_id for s in sessions})!=len(sessions):return out|{"status":"hold_empty_or_duplicate_sessions"}
    version,lib=library();daily={};rows=[];weekly={}
    for s in sessions:
        if (not nonblank(s.session_id) or s.modality not in MODALITIES or s.role not in ROLES or not integer(s.week,1) or s.week>c["weeks"]
            or not integer(s.day,1) or s.day>7 or not nonblank(s.context) or not nonblank(s.effort) or not nonblank(s.rationale)
            or not isinstance(s.measures,dict) or not s.measures or not set(s.measures)<=MODALITIES[s.modality]
            or not all(integer(v,1) for v in s.measures.values()) or not all(integer(v) for v in (s.work_seconds,s.rest_seconds,s.setup_seconds))
            or s.work_seconds<=0 or not isinstance(s.equipment,(list,tuple)) or not set(s.equipment)<=set(c["equipment"])):
            return out|{"status":"hold_invalid_modality_dose_equipment_or_timing"}
        # Timed submeasures are bounded by independently supplied elapsed work/rest.
        if any(s.measures.get(m,0)>s.work_seconds for m in ("isometric_hold","mobility_static","aerobic_qualifying_time","conditioning_work","carry_duration")) or s.measures.get("conditioning_rest",0)>s.rest_seconds:
            return out|{"status":"hold_inconsistent_timed_measure"}
        # Optional exercise references must bind to current catalog content; a hash without an ID is invalid.
        if s.exercise_id is not None:
            if s.exercise_id not in lib or s.exercise_hash!=digest(lib[s.exercise_id]):return out|{"status":"hold_stale_exercise_reference"}
        elif s.exercise_hash is not None:return out|{"status":"hold_invalid_exercise_reference"}
        # Review the exact decision version and its applicability to population and modality.
        rule=rule_review(db,s.decision_id,s.decision_version,c["population"],s.modality)
        if rule["status"]!="fictional_rule_for_review":return out|{"status":rule["status"]}
        # Elapsed budget includes coach-entered work, recovery and setup, separately from modality-specific exposure.
        k=(s.week,s.day);daily[k]=daily.get(k,0)+s.work_seconds+s.rest_seconds+s.setup_seconds
        if daily[k]>c["day_minutes"][s.day-1]*60:return out|{"status":"hold_daily_time_budget"}
        # Aggregate only matching week, measure, context and role; never sum unlike qualities into generic workload.
        for m,n in s.measures.items():
            k=(s.week,m,s.context,s.role);weekly[k]=weekly.get(k,0)+n
        rows.append(asdict(s)|{"decision_fingerprint":rule["fingerprint"]})
    # A missing week is unknown, not a zero-volume week. No generated progression.
    if {s.week for s in sessions}!=set(range(1,c["weeks"]+1)):return out|{"status":"hold_unplanned_week"}
    # Return a versioned, unapproved projection of supplied sessions, not generated progression.
    plan=dict(case_id=c["case_id"],intake_version=c["intake_version"],plan_version=plan_version,
        population=c["population"],goal=c["goal"],phase=c["phase"],library_schema=version,
        sessions=rows,weekly=[dict(week=w,measure=m,unit=MEASURES[m],context=x,role=r,amount=n) for (w,m,x,r),n in sorted(weekly.items())],
        daily=[dict(week=w,day=d,seconds=n) for (w,d),n in sorted(daily.items())],
        progression="coach review only",status="fictional_unapproved")
    return out|{"status":"draft_for_owner_review","plan":plan,"fingerprint":digest(plan)}

# Render only fictional review artifacts and escape supplied values before placing them in HTML.
def render(plan):
    if not plan or plan.get("status")!="fictional_unapproved":raise ValueError("fictional draft only")
    rows="".join("<tr>"+"".join("<td>"+escape(str(v))+"</td>" for v in (s["week"],s["day"],s["modality"],s["context"],s["role"],", ".join(f"{k}: {v}" for k,v in s["measures"].items()),s["effort"]))+"</tr>" for s in plan["sessions"])
    return '<!doctype html><html lang="en"><meta charset="utf-8"><title>Fictional review draft</title><h1>Fictional unapproved review draft — not for training</h1><p>'+escape(plan["goal"])+'</p><table><thead><tr><th>Week</th><th>Day</th><th>Quality</th><th>Context</th><th>Role</th><th>Dose records</th><th>Effort</th></tr></thead><tbody>'+rows+'</tbody></table></html>'

def example():
    raw=dict(case_id="SYN-universal",intake_version="v1",population="recreational",goal="fictional mixed training",phase=None,safety="normal",weeks=2,day_minutes=[30]*7,equipment=["floor"],context="concurrent",external_reviewed=True,scope_reviewed=True,synthetic=True)
    # Every modality adapter exercised; all values arbitrary software fixtures.
    sessions=[Session(f"SYN-{w}-{i}",w,i%7+1,q,"practice",{sorted(ms)[0]:1},"fictional comparable context",30,20,10,("floor",),"SYN-"+q,"v1",effort="fixture only",rationale="test units") for w in (1,2) for i,(q,ms) in enumerate(MODALITIES.items())]
    with closing(database()) as db:
        for q in MODALITIES:register(db,fixture(q,"recreational"),fictional=True)
        return assemble(db,raw,sessions,suitability="accepted",payment_verified=True,intake_accepted=True,cross_quality_reviewed=True)

if __name__=="__main__":print(json.dumps(example(),indent=2))
