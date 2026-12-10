"""Disposable CI integration of provider-shaped sessions and sync receipts.
No live authentication, production endpoint or native payload persistence.
"""
import hashlib,hmac,os
from .hosted_session_projection_candidate import project
from .hosted_sync_admission_candidate import evaluate
from .provider_identity_candidate import canonical_uuid

def attempt(db,proof,intent,payload,now,*,fictional=False,interrupt=None):
    hold="review-required"
    if fictional is not True or os.environ.get("CI")!="true" or os.environ.get("BFIT_DISPOSABLE_SYNC_DB")!="1":return hold
    if not isinstance(payload,bytes) or not 1<=len(payload)<=262144:return hold
    if not isinstance(intent,dict) or not isinstance(proof,dict):return hold
    subject=proof.get("sub");sid=proof.get("session_id");request=intent.get("requestId")
    if not all(canonical_uuid(v) for v in (subject,sid,request)):return hold
    digest=hashlib.sha256(payload).hexdigest()
    if not isinstance(intent.get("payloadDigest"),str) or not hmac.compare_digest(digest,intent["payloadDigest"]):return hold
    try:
        with db.transaction():
            db.execute("SET LOCAL lock_timeout='3s'")
            db.execute("SET LOCAL statement_timeout='5s'")
            # All combined attempts lock account first, then provider session.
            a=db.execute("SELECT * FROM bfit_sync_fixture.account WHERE subject=%s FOR UPDATE",(subject,)).fetchone()
            if not a:return hold
            session=project(db,proof,now,fictional=True)
            if not session:return hold
            prior=db.execute("SELECT * FROM bfit_sync_fixture.receipt WHERE subject=%s AND epoch=%s AND request_id=%s",(subject,a["epoch"],request)).fetchone()
            if prior and (prior["digest"]!=digest or prior["parent"]!=intent.get("expectedRevision")):return hold
            account=dict(subject=subject,epoch=a["epoch"],enabled=a["enabled"],role="client",lifecycle=a["lifecycle"])
            head=dict(subject=subject,epoch=a["epoch"],revision=prior["parent"] if prior else a["revision"],safetyHold=a["safety_hold"])
            if evaluate(proof,session,account,intent,head,now,fictional=True)["status"]!="fictional-admission-reviewed":return hold
            # Existing transaction fixture has its own session gate. Do not
            # mint or replace a session from the projection: both must agree.
            result=db.execute("SELECT bfit_sync_fixture.attempt(%s,%s,%s,%s,%s,%s,%s,%s,%s) AS status",(subject,sid,a["epoch"],request,digest,intent["expectedRevision"],now,intent["expires"],intent["consent"])).fetchone()["status"]
            if result not in ("fixture-committed","fixture-replay-noop"):return hold
            if interrupt:raise RuntimeError("fictional interruption")
            saved=db.execute("SELECT digest,parent,revision FROM bfit_sync_fixture.receipt WHERE subject=%s AND epoch=%s AND request_id=%s",(subject,a["epoch"],request)).fetchone()
            if not saved or saved["digest"]!=digest or saved["parent"]!=intent["expectedRevision"] or saved["revision"]!=saved["parent"]+1:raise RuntimeError("receipt mismatch")
            if project(db,proof,now,fictional=True)!=session:raise RuntimeError("session changed")
            return result
    except Exception:return hold
