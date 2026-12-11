"""Synthetic integration seam only: no hosted auth, storage, writes or production permission.
The existing nine-family preflight remains unchanged. Advanced commands are NOT native
snapshot rows. A qualified replay is evidence for review, never write authorization.
"""
from .nine_family_server_preflight import exact, integer, ident, hex_digest, rows, raw_digest

PIN="3affe93075c547b4ce5e3e52114ed76c3f7ce982"
HOLD=dict(status="review-required",writeAuthorized=False,releaseAdmission=False)
KEYS=("build","subject","tenant","epoch","baseVersion","commandId","historyDigest","commandDigest","candidateDigest","nativeDigest")
def review(binding,*,trusted_scope,trusted_control,trusted_replay,native_before,native_after,history,command,candidate,fictional=False):
    try:
        if fictional is not True or not exact(binding,KEYS):return HOLD.copy()
        b=binding
        if b["build"]!=PIN or not all(ident(b[k]) for k in ("subject","tenant","commandId")) or not integer(b["epoch"]) or b["epoch"]!=1 or not integer(b["baseVersion"]) or b["baseVersion"]>=1000:return HOLD.copy()
        if not all(hex_digest(b[k]) for k in ("historyDigest","commandDigest","candidateDigest","nativeDigest")):return HOLD.copy()
        scope=dict(subject=b["subject"],tenant=b["tenant"],epoch=b["epoch"])
        if trusted_scope!={**scope,"verified":True,"sessionActive":True}:return HOLD.copy()
        if trusted_control!={**scope,"consentEnabled":True,"safetyClear":True,"version":b["baseVersion"]}:return HOLD.copy()
        if not isinstance(history,list) or len(history)!=b["baseVersion"] or not isinstance(command,dict) or command.get("id")!=b["commandId"] or command.get("epoch")!=b["epoch"] or command.get("expectedVersion")!=b["baseVersion"]:return HOLD.copy()
        if any(not isinstance(c,dict) or c.get("expectedVersion")!=i or c.get("epoch")!=b["epoch"] or not ident(c.get("id")) for i,c in enumerate(history)):return HOLD.copy()
        ids=[c["id"] for c in history]+[command["id"]]
        if len(set(ids))!=len(ids):return HOLD.copy()
        if raw_digest(history)!=b["historyDigest"] or raw_digest(command)!=b["commandDigest"] or raw_digest(candidate)!=b["candidateDigest"]:return HOLD.copy()
        if rows(native_before)!=rows(native_after) or raw_digest(rows(native_before))!=b["nativeDigest"]:return HOLD.copy()
        if trusted_replay!={"binding":b,"scope":scope,"version":b["baseVersion"]+1,"semanticValid":True,"historyPreserved":True}:return HOLD.copy()
        return {**HOLD,"status":"fixture-integration-reviewed"}
    except (ValueError,TypeError,KeyError,AttributeError,OverflowError):return HOLD.copy()
