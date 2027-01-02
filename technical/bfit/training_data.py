"""Synthetic multimodal workload, plan revisions, and reviewed alternatives.
Records coach-authored inputs; does not generate a dose or approve a customer plan.
"""
from dataclasses import dataclass,asdict
from contextlib import closing
import json
import sqlite3
from .core import ROOT
from .programming import library,digest,RULES,feedback_review
from .pricing import integer

# Each measure keeps its own unit and definition. No cross-unit or indirect-set conversion.
MEASURES={
 "strength_direct_sets":"sets","hypertrophy_direct_sets":"sets",
 "isometric_sets":"sets","isometric_hold":"seconds",
 "mobility_active":"repetitions","mobility_static":"seconds",
 "plyometric_contacts":"contacts","acceleration_distance":"meters",
 "max_velocity_fast_zone":"meters","sprint_run_in":"meters",
 "braking_trials":"trials","planned_cuts":"cuts","reactive_agility":"trials",
 "aerobic_qualifying_time":"seconds","conditioning_work":"seconds","conditioning_rest":"seconds",
 "power_repetitions":"repetitions","throw_repetitions":"repetitions",
 "skill_practice":"repetitions","carry_distance":"meters","carry_duration":"seconds"
}
ROLES=("develop","maintain","practice")
POPULATIONS=("general_adult","recreational","competitive_athlete","hybrid")
# Use an isolated in-memory database for this fictional data contract; it is not the connected athlete database.
def database():
    db=sqlite3.connect(":memory:")
    db.row_factory=sqlite3.Row
    db.executescript((ROOT/"technical/sql/011_training_data.sql").read_text())
    return db

@dataclass(frozen=True)
# An exposure is one typed amount with explicit source, context and role, not a generic training-load score.
class Exposure:
    key:str
    measure:str
    amount:int
    role:str
    context:str # explicit comparable target/group/mode/effort/intensity/counting convention
    source:str # planned or external
    exercise_id:str|None=None
    catalog_hash:str|None=None
    decision_ref:str="U03"

@dataclass(frozen=True)
class Record:
    case_id:str
    intake_version:str
    plan_version:str
    population:str
    goal:str
    phase:str|None
    weeks:int
    safety:str
    external_reviewed:bool
    synthetic:bool=False

# Plan records are fictional and versioned; competitive-athlete records need a phase, and safety/external-work review must be explicit.
def validate_record(r):
    return (r.synthetic is True and isinstance(r.case_id,str) and r.case_id.startswith("SYN-")
            and all(isinstance(v,str) and v.strip() for v in (r.intake_version,r.plan_version,r.goal))
            and r.population in POPULATIONS and integer(r.weeks,1) and r.weeks<=52
            and (r.population!="competitive_athlete" or isinstance(r.phase,str) and bool(r.phase.strip()))
            and r.safety=="normal" and r.external_reviewed is True)

def record_plan(db,r,entries,*,fictional_reviewed=False):
    """entries = (week, day, Exposure). No automatic authorization or dose recommendation."""
    out=dict(environment="synthetic",auto_delivery=False,auto_progress=False,owner_approved=False)
    if fictional_reviewed is not True or not validate_record(r):
        return out|{"status":"hold_unverified_record_or_safety"}
    version,lib=library()
    if not entries: return out|{"status":"hold_empty_plan"}
    # Require unique exposure keys across the plan version, including external workload entries.
    seen=set()
    for week,day,e in entries:
        if (not integer(week,1) or week>r.weeks or not integer(day,1) or day>7
            or not isinstance(e.key,str) or not e.key.strip() or e.key in seen
            or e.measure not in MEASURES or not integer(e.amount,1) or e.role not in ROLES
            or not isinstance(e.context,str) or not e.context.strip()
            or e.source not in ("planned","external") or e.decision_ref not in RULES):
            return out|{"status":"hold_invalid_or_duplicate_exposure"}
        seen.add(e.key)
        # Bind optional exercise provenance to the entire current library record, not merely the stable ID.
        if e.exercise_id is not None:
            if e.exercise_id not in lib or e.catalog_hash!=digest(lib[e.exercise_id]):
                return out|{"status":"hold_stale_or_unknown_exercise"}
        elif e.catalog_hash is not None:
            return out|{"status":"hold_invalid_exercise_reference"}
    if not any(e.source=="planned" for _,_,e in entries):
        return out|{"status":"hold_no_added_work"}
    # Fingerprint the original entries and record version before storing them; revisions are separate records.
    fingerprint=digest(dict(record=asdict(r),entries=[(w,d,asdict(e)) for w,d,e in entries],library_schema=version))
    # Persist the plan header and its exposure rows in one transaction.
    with db:
        db.execute("INSERT INTO plan_versions VALUES (?,?,?,?,?,?,?,?,?)",
            (r.case_id,r.plan_version,r.intake_version,r.population,r.goal,r.phase,r.weeks,version,fingerprint))
        db.executemany("INSERT INTO exposure_rows VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            [(r.case_id,r.plan_version,e.key,w,d,e.measure,MEASURES[e.measure],e.amount,e.role,e.context,e.source,
              e.exercise_id,e.catalog_hash,e.decision_ref) for w,d,e in entries])
    return out|{"status":"recorded_fictional_unapproved_plan","fingerprint":fingerprint}

def record_actual(db,case_id,plan_version,key,*,amount,status,context,effort,recovery,safety,fictional=False):
    """Only one initial observation per planned exposure. Corrections require a future revision contract."""
    if fictional is not True or status not in ("completed","partial","missed") or not integer(amount) or not all(isinstance(v,str) and v.strip() for v in (context,effort,recovery,safety)):
        raise ValueError("invalid fictional observation")
    # Distinguish an explicitly missed exposure (zero) from a missing observation (no row).
    if status=="missed" and amount!=0 or status!="missed" and amount==0:
        raise ValueError("inconsistent observation")
    with db:
        db.execute("INSERT INTO actual_rows VALUES (?,?,?,?,?,?,?,?,?)",
            (case_id,plan_version,key,amount,status,context,effort,recovery,safety))

def weekly_report(db,case_id,plan_version):
    """Do not aggregate different context, roles or measures. Unlogged actual stays NULL."""
    rows=[dict(r) for r in db.execute("SELECT * FROM weekly_workload WHERE case_id=? AND plan_version=? ORDER BY week,measure,context,role",(case_id,plan_version))]
    return dict(environment="synthetic",rows=rows,auto_progress=False,auto_delivery=False)

# Review planned exposures against their own actual rows; external reports are not performed observations.
def review_week(db,case_id,plan_version,week):
    records=[dict(r) for r in db.execute("""SELECT e.*,a.amount actual_amount,a.status actual_status,a.context actual_context,
        a.effort,a.recovery,a.safety FROM exposure_rows e LEFT JOIN actual_rows a USING(case_id,plan_version,exposure_key)
        WHERE e.case_id=? AND e.plan_version=? AND e.week=? AND e.source='planned'""",(case_id,plan_version,week))]
    out=dict(auto_progress=False,auto_delivery=False,owner_approved=False)
    if not records:return out|{"status":"hold_no_planned_exposures"}
    # A recorded safety concern takes priority even when other planned exposures have no actual observation.
    for s in ("urgent","pain","uncertain"):
        if any(r["safety"]==s for r in records):
            return out|{"status":feedback_review(safety=s,completion="unknown",effort_matched=False,recovery="unknown",setup_comparable=False)["status"]}
    if any(r["actual_status"] is None for r in records):
        return out|{"status":"hold_missing_actuals"}
    if any(r["safety"]!="normal" or r["recovery"]!="normal" for r in records):
        return out|{"status":"hold_recovery_or_safety_review"}
    # Comparable actuals require matching context, dose, completion and effort; review is not automatic progression.
    if any(r["context"]!=r["actual_context"] or r["actual_status"]!="completed" or r["effort"]!="matched" or r["amount"]!=r["actual_amount"] for r in records):
        return out|{"status":"hold_review_no_catchup"}
    return out|{"status":"coach_review_maintain_or_progress_one_variable"}

# An alternative is an explicit comparison of retained and changed stimulus; no automatic substitution or transfer of dose.
def substitution_review(source_id,target_id,*,source_hash,target_hash,relationship,retained,changed,
                        equipment_verified=False,suitability_verified=False,fictional=False):
    out=dict(environment="synthetic",auto_substitute=False,owner_approved=False)
    _,lib=library()
    if fictional is not True or source_id==target_id or source_id not in lib or target_id not in lib:
        return out|{"status":"hold_unknown_or_invalid_reference"}
    if source_hash!=digest(lib[source_id]) or target_hash!=digest(lib[target_id]):
        return out|{"status":"hold_stale_library_reference"}
    if relationship not in ("close","partial","practice_only") or not all(isinstance(v,str) and v.strip() for v in (retained,changed)):
        return out|{"status":"hold_missing_stimulus_comparison"}
    # Catalog membership and a stated relationship do not establish equipment availability or individual suitability.
    if equipment_verified is not True or suitability_verified is not True:
        return out|{"status":"hold_unverified_suitability"}
    return out|{"status":"alternative_for_coach_review","relationship":relationship,"retained":retained,"changed":changed,
                "requires_new_dose_review":True}

def demo():
    _,lib=library()
    r=Record("SYN-multimodal","SYN-intake-v1","v1","recreational","fictional mixed workload",None,4,"normal",True,True)
    entries=[(1,1,Exposure("a","strength_direct_sets",2,"develop","squat/direct/controlled","planned","BFIT-00001",digest(lib["BFIT-00001"]))),
             (1,3,Exposure("b","aerobic_qualifying_time",600,"maintain","walk/talk-test","planned")),
             (1,4,Exposure("c","mobility_static",60,"practice","comfortable range","planned")),
             (1,5,Exposure("d","strength_direct_sets",2,"develop","squat/direct/controlled","external")),
             (2,1,Exposure("e","strength_direct_sets",2,"develop","squat/direct/controlled","planned"))]
    with closing(database()) as db:
        plan=record_plan(db,r,entries,fictional_reviewed=True)
        record_actual(db,r.case_id,r.plan_version,"a",amount=2,status="completed",context="squat/direct/controlled",effort="matched",recovery="normal",safety="normal",fictional=True)
        record_actual(db,r.case_id,r.plan_version,"b",amount=0,status="missed",context="walk/talk-test",effort="unknown",recovery="normal",safety="normal",fictional=True)
        return dict(plan=plan,weekly=weekly_report(db,r.case_id,r.plan_version),
            review=review_week(db,r.case_id,r.plan_version,1),measure_count=len(MEASURES))

if __name__=="__main__":
    print(json.dumps(demo(),indent=2))
