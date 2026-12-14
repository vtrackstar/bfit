"""Fictional offline ledger review for the exact nonpartitioned trial schema.
No hosted access, production signer, repair, or restore admission.
"""
import hashlib,hmac,json,os
from .check_current_mixed_initial_sql import one
TABLES=("restore_review","customer_journal","initial_receipt","anchor","event","head")
DOMAIN=b"bfit-fictional-nonpartitioned-deletion-ledger-v1\x00"
MAX=10000
def guard(db):
    assert os.environ.get("CI")=="true" and os.environ.get("BFIT_SYNTHETIC_DSN")=="postgresql://bfit_fixture:local_fixture_only@127.0.0.1:5432/bfit_synthetic"
    assert db.info.dbname=="bfit_synthetic" and db.info.host=="127.0.0.1"
    assert one(db,"SELECT current_user='bfit_fixture' AS result")
def clock(db):
    return one(db,"SELECT floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS result")
def inventory(db):
    guard(db)
    fences=db.execute("""SELECT i.account_id::text AS account,i.auth_subject::text AS subject,i.revision AS "identityRevision",c.enabled,c.revision AS "consentRevision",c.epoch
        FROM bfit_account.identity i LEFT JOIN bfit_training_candidate.consent c USING(account_id)
        WHERE i.lifecycle='deletion-review' ORDER BY i.account_id LIMIT %s""",(MAX+1,)).fetchall()
    jobs=db.execute("""SELECT job_id::text AS "jobId",account_id::text AS account,subject::text,identity_revision AS "identityRevision",consent_revision AS "consentRevision",epoch,review_digest AS "reviewDigest",state
        FROM bfit_deletion_job.job ORDER BY account_id LIMIT %s""",(MAX+1,)).fetchall()
    assert len(fences)<=MAX and len(jobs)<=MAX
    return dict(fences=fences,jobs=jobs)
def canonical(obj):
    return json.dumps(obj,sort_keys=True,separators=(",",":"),ensure_ascii=True,allow_nan=False).encode("ascii")
def sign(obj,key):
    assert type(key) is bytes and len(key)==32
    raw=canonical(obj)
    return raw,hmac.new(key,DOMAIN+raw,hashlib.sha256).hexdigest()
def review(db,raw,tag,*,key,expected_generation):
    guard(db)
    hold="ledger-hold"
    # The trusted expected generation must come from outside the restored DB.
    if type(raw) is not bytes or len(raw)>8388608 or type(key) is not bytes or len(key)!=32 or type(tag) is not str or type(expected_generation) is not int or expected_generation<1:
        return hold
    if not hmac.compare_digest(hmac.new(key,DOMAIN+raw,hashlib.sha256).hexdigest(),tag):
        return hold
    try: ledger=json.loads(raw)
    except (ValueError,UnicodeError):return hold
    if type(ledger) is not dict or set(ledger)!={"scope","generation","issuedAt","expiresAt","fences","jobs"} or canonical(ledger)!=raw:
        return hold
    if ledger["scope"]!="fictional-nonpartitioned-trial-v1" or type(ledger["generation"]) is not int or ledger["generation"]!=expected_generation:
        return hold
    if any(type(ledger[k]) is not int for k in ("issuedAt","expiresAt")) or not 0<ledger["expiresAt"]-ledger["issuedAt"]<=120000:
        return hold
    started=clock(db)
    if not ledger["issuedAt"]<=started<ledger["expiresAt"]:
        return hold
    actual=inventory(db)
    if any(type(ledger[k]) is not list or len(ledger[k])>MAX or ledger[k]!=actual[k] for k in ("fences","jobs")):
        return "inventory-hold"
    fences={f["account"]:f for f in actual["fences"]}
    for f in fences.values():
        if f["enabled"] is not False or type(f["epoch"]) is not int or f["epoch"]<1 or type(f["consentRevision"]) is not int:
            return "fence-hold"
    for j in actual["jobs"]:
        f=fences.get(j["account"])
        if f is None or any(f[k]!=j[k] for k in ("subject","identityRevision","consentRevision","epoch")):
            return "fence-hold"
        for table in TABLES:
            if one(db,"SELECT EXISTS(SELECT 1 FROM bfit_training_candidate."+table+" WHERE account_id=%s) AS result",(j["account"],)):
                return "resurrection-hold"
        if one(db,"SELECT EXISTS(SELECT 1 FROM bfit_customer_state.credential WHERE (account=%s OR subject=%s) AND (state<>'retired' OR nonce IS NOT NULL OR ciphertext IS NOT NULL)) AS result",(j["account"],j["subject"])):
            return "credential-hold"
    ended=clock(db)
    if not started<=ended<ledger["expiresAt"]:return hold
    return "fictional-ledger-reviewed"
