"""Isolated hosted synchronization admission contract. Never grants live write authority.
Trusted server adapters must supply verified proof, current session, account and intent
in the same transaction as a future write. This module is a decision-only rehearsal.
"""
from .provider_identity_candidate import canonical_uuid

def evaluate(proof,session,account,intent,head,now,*,fictional=False):
    hold=lambda reason: dict(status="review-required",reason=reason,writeAuthorized=False,releaseAdmission=False)
    if fictional is not True:return hold("environment")
    try:
        if type(now) is not int or now<0:return hold("clock")
        if not isinstance(proof,dict) or set(proof)!={"verified","iss","aud","sub","session_id","iat","exp","alg"}:return hold("proof")
        if proof["verified"] is not True or proof["iss"]!="https://plymigufepnnlzgybpuh.supabase.co/auth/v1" or proof["aud"]!="authenticated" or proof["alg"]!="ES256":return hold("proof")
        subject,sid=proof["sub"],proof["session_id"]
        if not canonical_uuid(subject) or not canonical_uuid(sid):return hold("proof")
        if type(proof["iat"]) is not int or type(proof["exp"]) is not int or not 0<=now-proof["iat"]<=300 or not now<proof["exp"] or proof["exp"]-proof["iat"]>3600:return hold("proof-time")
        if not isinstance(session,dict) or set(session)!={"subject","sessionId","active","checkedAt","expires"}:return hold("session")
        if session["subject"]!=subject or session["sessionId"]!=sid or session["active"] is not True or type(session["checkedAt"]) is not int or session["checkedAt"]!=now or type(session["expires"]) is not int or session["expires"]<=now:return hold("session")
        if not isinstance(account,dict) or set(account)!={"subject","epoch","enabled","role","lifecycle"}:return hold("account")
        if account["subject"]!=subject or account["enabled"] is not True or account["role"]!="client" or account["lifecycle"]!="active" or type(account["epoch"]) is not int or account["epoch"]<0:return hold("account")
        if not isinstance(intent,dict) or set(intent)!={"subject","sessionId","epoch","consent","operation","expectedRevision","expires","requestId","payloadDigest"}:return hold("intent")
        if intent["subject"]!=subject or intent["sessionId"]!=sid or type(intent["epoch"]) is not int or intent["epoch"]!=account["epoch"] or intent["consent"] is not True or intent["operation"]!="sync" or type(intent["expires"]) is not int or not now<intent["expires"]<=now+120 or not canonical_uuid(intent["requestId"]):return hold("intent")
        import re
        if not isinstance(intent["payloadDigest"],str) or not re.fullmatch("[a-f0-9]{64}",intent["payloadDigest"]):return hold("intent")
        if not isinstance(head,dict) or set(head)!={"subject","epoch","revision","safetyHold"} or head["subject"]!=subject or type(head["epoch"]) is not int or head["epoch"]!=account["epoch"] or head["safetyHold"] is not False:return hold("head")
        if type(head["revision"]) is not int or head["revision"]<0 or type(intent["expectedRevision"]) is not int or intent["expectedRevision"]!=head["revision"]:return hold("revision")
        return dict(status="fictional-admission-reviewed",reason="matched",writeAuthorized=False,releaseAdmission=False,requiresAtomicRecheck=True,requiresReceiptReconciliation=True)
    except Exception:return hold("invalid")
