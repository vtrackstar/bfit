"""Minimal synthetic admission receipt. No action dispatch, real data or provider access."""
import re
from .store import connect
from .contracts import Hold
ID=re.compile(r"fixture-[a-z0-9-]{1,62}\Z")
DIGEST=re.compile(r"[a-f0-9]{64}\Z")
FIELDS=("tenant","intent","actor","object_id","revision","action","evidence_digest")
def record_admission(row,*,fictional=False,session_guard=None):
    if (fictional is not True or not isinstance(row,dict) or set(row)!=set(FIELDS)
        or not all(isinstance(row[k],str) and ID.fullmatch(row[k]) for k in FIELDS[:5])
        or row["action"] not in ("check-in","review","delivery")
        or not isinstance(row["evidence_digest"],str) or not DIGEST.fullmatch(row["evidence_digest"])):
        raise Hold("invalid_fictional_admission")
    with connect() as db,db.transaction():
        # Exact record insert and readback, serialized within the existing synthetic backend.
        db.execute("SELECT pg_advisory_xact_lock(58241004)")
        if session_guard is not None:session_guard(db)
        args=(row["tenant"],row["intent"])
        prior=db.execute("SELECT * FROM bfit_synthetic.app_intent_admission WHERE tenant=%s AND intent=%s",args).fetchone()
        if prior:
            if dict(prior)!=row:raise Hold("admission_conflict")
            return "replay_noop"
        db.execute("INSERT INTO bfit_synthetic.app_intent_admission VALUES (%s,%s,%s,%s,%s,%s,%s)",tuple(row[k] for k in FIELDS))
        saved=db.execute("SELECT * FROM bfit_synthetic.app_intent_admission WHERE tenant=%s AND intent=%s",args).fetchone()
        if dict(saved)!=row:raise Hold("admission_readback_mismatch")
        if session_guard is not None:session_guard(db)
        return "fictional_admission_recorded"
