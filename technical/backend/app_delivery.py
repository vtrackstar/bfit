"""Local PostgreSQL receipt evidence only; no provider call or delivery authorization."""
import re
from .store import connect
from .contracts import Hold
ID=re.compile(r"fixture-[a-z0-9-]{1,62}\Z")
DIGEST=re.compile(r"[a-f0-9]{64}\Z")
FIELDS=("tenant","obligation","revision","intent","evidence_digest","receipt","outcome")

def valid(row):
    return (isinstance(row,dict) and set(row)==set(FIELDS)
        and all(isinstance(row[k],str) and ID.fullmatch(row[k]) for k in ("tenant","obligation","intent","receipt"))
        and type(row["revision"]) is int and 1<=row["revision"]<=10000
        and isinstance(row["evidence_digest"],str) and DIGEST.fullmatch(row["evidence_digest"])
        and row["outcome"] in ("uncertain","confirmed"))

def record(row,*,fictional=False):
    if fictional is not True or not valid(row):raise Hold("invalid_fictional_receipt")
    # Use existing local-only connection guard. No arbitrary connection injection or HTTP route.
    with connect() as db,db.transaction():
        # Single lock deliberately serializes all synthetic receipt evidence; measure before changing granularity.
        db.execute("SELECT pg_advisory_xact_lock(58241003)")
        old=db.execute("SELECT * FROM bfit_synthetic.app_delivery_evidence WHERE tenant=%s AND intent=%s",(row["tenant"],row["intent"])).fetchone()
        if old:
            if dict(old)!=row:raise Hold("intent_conflict")
            return "replay_noop"
        last=db.execute("SELECT * FROM bfit_synthetic.app_delivery_evidence WHERE tenant=%s AND obligation=%s ORDER BY revision DESC LIMIT 1",(row["tenant"],row["obligation"])).fetchone()
        if row["revision"]!=(last["revision"]+1 if last else 1):raise Hold("revision_conflict")
        other=db.execute("SELECT 1 FROM bfit_synthetic.app_delivery_evidence WHERE tenant=%s AND receipt=%s AND obligation<>%s LIMIT 1",(row["tenant"],row["receipt"],row["obligation"])).fetchone()
        if other:raise Hold("receipt_reused")
        if last and (last["outcome"]!="uncertain" or row["outcome"]!="confirmed" or row["receipt"]!=last["receipt"] or row["evidence_digest"]!=last["evidence_digest"]):raise Hold("reconcile_original_receipt_only")
        db.execute("INSERT INTO bfit_synthetic.app_delivery_evidence VALUES (%s,%s,%s,%s,%s,%s,%s)",tuple(row[k] for k in FIELDS))
        saved=db.execute("SELECT * FROM bfit_synthetic.app_delivery_evidence WHERE tenant=%s AND intent=%s",(row["tenant"],row["intent"])).fetchone()
        if dict(saved)!=row:raise Hold("readback_mismatch")
        return "fictional_evidence_recorded"
