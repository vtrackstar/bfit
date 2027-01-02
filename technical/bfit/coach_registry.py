"""Fictional decision registry and comparable outcomes. Never confers actual owner approval."""
from dataclasses import dataclass,asdict
from contextlib import closing
from datetime import date
from decimal import Decimal,InvalidOperation
import sqlite3,json
from .core import ROOT
from .programming import digest
from .training_data import POPULATIONS

def nonblank(x): return isinstance(x,str) and bool(x.strip())
def iso(x):
    try: return isinstance(x,str) and date.fromisoformat(x).isoformat()==x
    except ValueError: return False

@dataclass(frozen=True)
# A decision version retains evidence directness, alternatives, limitations, test reference and revision trigger together.
class Decision:
    decision_id:str
    version:str
    population:str
    quality:str
    objective:str
    choice:str
    rationale:str
    evidence_ref:str
    evidence_directness:str
    alternative:str
    limitation:str
    test_ref:str
    update_trigger:str
    status:str="provisional"  # fixture_approved is NEVER actual approval
    review_date:str|None=None
    outcome:str|None=None

def database():
    db=sqlite3.connect(":memory:");db.row_factory=sqlite3.Row
    db.executescript((ROOT/"technical/sql/012_coach_registry.sql").read_text())
    return db

# Only synthetic decision IDs can enter this registry; fixture approval is test metadata, not actual owner authorization.
def register(db,d,*,fictional=False):
    if fictional is not True or not nonblank(d.decision_id) or not d.decision_id.startswith("SYN-"):
        raise ValueError("fictional registry only")
    required=("version","quality","objective","choice","rationale","evidence_ref","evidence_directness","alternative","limitation","test_ref","update_trigger")
    if d.population not in POPULATIONS or not all(nonblank(getattr(d,k)) for k in required):
        raise ValueError("incomplete decision record")
    if d.status not in ("provisional","fixture_approved","retired") or (d.status!="provisional" and not iso(d.review_date)):
        raise ValueError("invalid fictional review status")
    # Persist the complete versioned decision; the registry schema enforces immutable records.
    with db: db.execute("INSERT INTO decisions VALUES (?,?,?,?,?,?)",(d.decision_id,d.version,d.population,d.quality,d.status,json.dumps(asdict(d),sort_keys=True)))
    return digest(asdict(d))

# A reviewed decision is scoped to the exact version, population and quality; no fallback to another rule.
def rule_review(db,decision_id,version,population,quality):
    row=db.execute("SELECT * FROM decisions WHERE decision_id=? AND version=?",(decision_id,version)).fetchone()
    out=dict(actual_owner_approved=False,auto_apply=False)
    if not row or row["population"]!=population or row["quality"]!=quality:
        return out|{"status":"hold_missing_or_out_of_scope_decision"}
    if row["status"]!="fixture_approved":
        return out|{"status":"hold_unreviewed_decision"}
    return out|{"status":"fictional_rule_for_review","fingerprint":digest(json.loads(row["record_json"]))}

@dataclass(frozen=True)
class Outcome:
    case_id:str
    protocol_id:str
    protocol_version:str
    context:str
    metric:str
    unit:str
    direction:str
    day:str
    value:str|None
    valid:bool

def compare(a,b,*,fictional=False):
    out=dict(environment="synthetic",change=None,percent_change=None,causal_claim=False,auto_progress=False)
    if fictional is not True or not nonblank(a.case_id) or not a.case_id.startswith("SYN-") or a.case_id!=b.case_id:
        return out|{"status":"hold_case"}
    # Compare outcomes only under matching measurement protocol, context, metric, unit and direction.
    fields=("protocol_id","protocol_version","context","metric","unit","direction")
    if any(not nonblank(getattr(a,k)) or getattr(a,k)!=getattr(b,k) for k in fields) or a.direction not in ("higher","lower","descriptive"):
        return out|{"status":"hold_noncomparable"}
    if not iso(a.day) or not iso(b.day) or a.day>=b.day or a.valid is not True or b.valid is not True:
        return out|{"status":"hold_invalid_or_unverified_observation"}
    # Use decimal arithmetic on supplied measurements; missing or non-finite observations cannot become zero.
    try: x,y=Decimal(a.value),Decimal(b.value)
    except (TypeError,InvalidOperation,ValueError): return out|{"status":"hold_missing_measurement"}
    if not x.is_finite() or not y.is_finite() or x<0 or y<0: return out|{"status":"hold_invalid_measurement"}
    # Report signed observed change in the original unit. A zero baseline has no defined percentage change; neither result establishes causation.
    delta=y-x
    return out|dict(status="comparable_observations_for_review",change=str(delta),
                    percent_change=str(round(100*delta/x,2)) if x else None,
                    direction=a.direction,meaning="observed change; measurement error and training attribution not inferred")

def fixture(quality="strength",population="general_adult"):
    return Decision("SYN-"+quality,"v1",population,quality,"fictional goal","coach supplies explicit dose",
        "fixture tests data plumbing","BFIT-PROGRAMMING-EVIDENCE.md U01–U08","framework only; no dose evidence",
        "manual review","no real prescription","test_consolidated.py","scope or evidence change","fixture_approved","2026-12-05")

def demo():
    with closing(database()) as db:
        d=fixture();register(db,d,fictional=True)
        return rule_review(db,d.decision_id,d.version,d.population,d.quality)
