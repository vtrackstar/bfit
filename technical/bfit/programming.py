"""Synthetic programming assistant: coach-specified bounds, no autonomous prescription."""
from dataclasses import dataclass,asdict
from hashlib import sha256
from contextlib import closing
import json
import sqlite3
from .core import ROOT,readiness
from .pricing import integer

RULES=("U01","U02","U03","U04","U05","U06","U07","U08")
# Stable serialization fingerprints the exact input or plan; a matching digest is not coach approval.
def digest(obj):
    return sha256(json.dumps(obj,sort_keys=True,separators=(",",":")).encode()).hexdigest()

# Use the reviewed repository catalog and stable IDs; do not infer a movement from its name.
def library():
    raw=json.loads((ROOT/"exercise-library/catalog.json").read_text())
    rows={r["id"]:r for r in raw["entries"]}
    if len(rows)!=len(raw["entries"]): raise ValueError("duplicate library ID")
    return raw["schema_version"],rows

@dataclass(frozen=True)
class Movement:
    exercise_id:str
    catalog_hash:str
    required_equipment:tuple
    familiar:bool
    quality:str
    role:str
    weekly_total_sets:int # coach-selected ceiling, includes explicitly reconciled existing direct sets
    existing_direct_sets:int
    reps:int
    work_seconds_per_set:int # includes both sides if applicable
    rest_seconds:int
    setup_seconds:int # each session containing this exercise
    max_sets_per_session:int
    effort:str
    rationale:str

@dataclass(frozen=True)
class Case:
    case_id:str
    intake_version:str
    population:str
    goal:str
    safety:str
    equipment:tuple
    day_minutes:tuple # 7 days, net time after existing training
    external_training_reviewed:bool=False
    scope_reviewed:bool=False
    synthetic:bool=False

def draft(case,movements,*,payment_verified=False,intake_accepted=False,suitability="unknown"):
    """Build one repeatable example week from coach-entered fixture limits.
    No default dose, load, progression, substitution or training prescription.
    """
    out=dict(environment="synthetic",status="hold",plan=None,delivery_enabled=False,
             authoring_enabled=False,checkout_enabled=False,owner_approved=False)
    # The prototype cannot accept real cases, even if other readiness inputs appear valid.
    if case.synthetic is not True or not case.case_id.startswith("SYN-"):
        return out|{"status":"hold_nonfictional_case"}
    # Safety routing precedes commercial readiness and draft construction.
    if case.safety!="normal":
        route={"urgent":"urgent_stop_and_emergency_guidance","pain":"stop_and_hcp_review",
               "uncertain":"stop_and_hcp_review","unusual_fatigue":"hold_recovery_review",
               "excessive_soreness":"hold_recovery_review"}
        return out|{"status":route.get(case.safety,"hold_safety_unknown")}
    gate=readiness(suitability=suitability,payment_verified=payment_verified,intake_accepted=intake_accepted,
                   intake_version=case.intake_version,approved_version=None,owner_approved=False)
    # Only the synthetic pre-approval state may enter assembly; delivery and authoring remain disabled.
    if gate["stage"]!="hold_approval":
        return out|{"status":gate["stage"]}
    if case.population!="general_adult" or not isinstance(case.goal,str) or not case.goal.strip() or case.scope_reviewed is not True:
        return out|{"status":"hold_manual_population_or_scope"}
    # Available minutes are net of existing training, not total time available in the day.
    if case.external_training_reviewed is not True or len(case.day_minutes)!=7 or not all(integer(n) for n in case.day_minutes):
        return out|{"status":"hold_external_work_or_schedule"}
    version,lib=library()
    if not movements or len({m.exercise_id for m in movements})!=len(movements):
        return out|{"status":"hold_missing_or_duplicate_movements"}
    for m in movements:
        # Bind the full reviewed exercise record to the supplied ID; stale content requires review.
        if m.exercise_id not in lib or m.catalog_hash!=digest(lib[m.exercise_id]):
            return out|{"status":"hold_stale_or_unknown_exercise"}
        # No inference from free-text library equipment/purpose; explicit reviewed mapping required.
        if (m.familiar is not True or not m.required_equipment or not set(m.required_equipment).issubset(case.equipment)
            or m.quality!="strength" or m.role not in ("develop","maintain","practice")
            or not m.effort.strip() or not m.rationale.strip()):
            return out|{"status":"hold_exercise_suitability_or_unvalidated_quality"}
        if not all(integer(v,minimum) for v,minimum in (
            (m.weekly_total_sets,0),(m.existing_direct_sets,0),(m.reps,1),(m.work_seconds_per_set,1),
            (m.rest_seconds,1),(m.setup_seconds,0),(m.max_sets_per_session,1))):
            return out|{"status":"hold_missing_dose_or_timing"}
        # The ceiling includes existing direct sets; exceeding it cannot be solved by prescribing negative work.
        if m.existing_direct_sets>m.weekly_total_sets:
            return out|{"status":"hold_existing_work_exceeds_ceiling"}
    # Deterministic greedy packing, coach input order preserved within each session.
    # Conservative rest after every set including final set. No auto reduction if infeasible.
    days=[dict(day=i+1,available_seconds=n*60,estimated_seconds=0,exercises=[]) for i,n in enumerate(case.day_minutes)]
    for m in movements:
        # Allocate only the difference between the explicit ceiling and existing direct exposure.
        remaining=m.weekly_total_sets-m.existing_direct_sets
        while remaining:
            eligible=[]
            for d in days:
                row=next((r for r in d["exercises"] if r["exercise_id"]==m.exercise_id),None)
                # Charge setup once per exercise per session; work and rest are charged for every set.
                extra=m.work_seconds_per_set+m.rest_seconds+(0 if row else m.setup_seconds)
                if (row is None or row["sets"]<m.max_sets_per_session) and d["estimated_seconds"]+extra<=d["available_seconds"]:
                    eligible.append((d,row,extra))
            # Greedy packing may miss a feasible alternative; hold for manual reallocation instead of silently cutting dose.
            if not eligible:
                return out|{"status":"hold_schedule_infeasible_or_manual_reallocation"}
            # Choose the least-filled eligible day with a deterministic day-index tie break.
            d,row,extra=min(eligible,key=lambda x:(x[0]["estimated_seconds"],x[0]["day"]))
            if row is None:
                row=dict(exercise_id=m.exercise_id,name=lib[m.exercise_id]["name"],sets=0,reps=m.reps,
                         effort=m.effort,rest_seconds=m.rest_seconds,role=m.role,quality=m.quality,
                         work_seconds_per_set=m.work_seconds_per_set,setup_seconds=m.setup_seconds,
                         rationale=m.rationale,decision_refs=["U02","U03","U04","U05","U07"])
                d["exercises"].append(row)
            row["sets"]+=1;d["estimated_seconds"]+=extra;remaining-=1
    # independent SQL aggregation, planned and external sets never double-counted.
    with closing(sqlite3.connect(":memory:")) as db:
        db.row_factory=sqlite3.Row
        db.executescript((ROOT/"technical/sql/010_programming.sql").read_text())
        db.executemany("INSERT INTO dose_budget VALUES (?,?,?)",[(m.exercise_id,m.weekly_total_sets,m.existing_direct_sets) for m in movements])
        db.executemany("INSERT INTO session_dose VALUES (?,?,?,?)",[(d["day"],r["exercise_id"],r["sets"],
            r["sets"]*(r["work_seconds_per_set"]+r["rest_seconds"])+r["setup_seconds"]) for d in days for r in d["exercises"]])
        totals=[dict(r) for r in db.execute("SELECT * FROM dose_summary ORDER BY exercise_id")]
        session_seconds={r["day"]:r["seconds"] for r in db.execute("SELECT day,SUM(seconds) seconds FROM session_dose GROUP BY day")}
    # SQL independently reconciles direct set counts and estimated session seconds, not physiological adequacy.
    if any(r["planned_sets"]+r["existing_direct_sets"]!=r["weekly_ceiling"] for r in totals) or any(session_seconds.get(d["day"],0)!=d["estimated_seconds"] for d in days):
        return out|{"status":"hold_reconciliation_failed"}
    # No additional work needed is a valid review outcome; do not manufacture a prescription.
    if not any(r["planned_sets"] for r in totals):
        return out|{"status":"hold_no_added_work_needed"}
    # Capture exact case, movement inputs and decision references in the unapproved review artifact.
    plan=dict(case_id=case.case_id,intake_version=case.intake_version,library_schema=version,
        input_fingerprint=digest(dict(case=asdict(case),movements=[asdict(m) for m in movements])),
        standard_refs=list(RULES),status="fictional_unapproved",week=days,weekly_direct_sets=totals,
        other_training="coach reviewed externally; no inferred indirect set equivalence",
        progression="manual review only; no automatic increase or missed-session catch-up",
        limitations="general adult familiar controlled strength example only; no individualized load or medical clearance")
    return out|dict(status="draft_for_owner_review",plan=plan,plan_fingerprint=digest(plan))

def feedback_review(*,safety,completion,effort_matched,recovery,setup_comparable):
    """Only routing; never changes dose or authorizes return."""
    out=dict(auto_progress=False,auto_delivery=False)
    if safety=="urgent": return out|{"status":"urgent_stop_and_emergency_guidance"}
    if safety in ("pain","uncertain"): return out|{"status":"stop_and_hcp_review"}
    if safety!="normal" or recovery!="normal": return out|{"status":"hold_recovery_or_safety_review"}
    # Missed, changed or noncomparable practice requires review, not automatic catch-up or an increased dose.
    if completion!="complete" or effort_matched is not True or setup_comparable is not True:
        return out|{"status":"hold_review_no_catchup"}
    return out|{"status":"coach_review_maintain_or_progress_one_variable"}

def demo():
    _,lib=library()
    c=Case("SYN-program-1","SYN-intake-v1","general_adult","fictional strength example","normal",
           ("dumbbell","stable_floor","stable_support"),(20,0,20,0,0,0,0),True,True,True)
    # Illustrative manually supplied dose, not a BFit universal recommendation.
    ms=[Movement("BFIT-00001",digest(lib["BFIT-00001"]),("dumbbell","stable_floor"),True,"strength","develop",4,0,8,40,90,60,2,"controlled effort; coach sets load","fictional coach input"),
        Movement("BFIT-00002",digest(lib["BFIT-00002"]),("stable_support",),True,"strength","maintain",4,2,8,40,90,60,2,"controlled effort; coach sets incline","fictional coach input")]
    return draft(c,ms,payment_verified=True,intake_accepted=True,suitability="accepted")

if __name__=="__main__":
    print(json.dumps(demo(),indent=2))
