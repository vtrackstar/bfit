"""Rollback-only PostgreSQL rehearsal of exact nine-family consent.
Temporary tables, fictional records, no durable sync authority or hosted access.
Existing four-family production-candidate store is NOT modified.
"""
import copy
from psycopg.pq import TransactionStatus
from psycopg.types.json import Jsonb
from .nine_family_server_preflight import preflight,candidate_digest,snapshot_digest,rows,ident,integer
from .contracts import Hold

def require_fixture(db,fictional):
    if fictional is not True or db.info.dbname!="bfit_synthetic" or db.info.host not in ("127.0.0.1","::1") or db.info.transaction_status!=TransactionStatus.INTRANS:
        raise Hold("Dedicated local transaction required")

def setup(db,*,fictional=False):
    require_fixture(db,fictional)
    db.execute("""CREATE TEMP TABLE nine_review_account(
      tenant text NOT NULL,subject text NOT NULL,identity jsonb NOT NULL,control jsonb NOT NULL,remote jsonb NOT NULL,
      PRIMARY KEY(tenant,subject)) ON COMMIT DROP""")
    db.execute("""CREATE TEMP TABLE nine_review_receipt(
      tenant text NOT NULL,subject text NOT NULL,intent text NOT NULL,receipt jsonb NOT NULL,
      committed_revision bigint,committed_digest text,
      PRIMARY KEY(tenant,intent), FOREIGN KEY(tenant,subject) REFERENCES nine_review_account(tenant,subject)) ON COMMIT DROP""")
    db.execute("""CREATE TEMP TABLE nine_review_history(
      tenant text NOT NULL,subject text NOT NULL,revision bigint NOT NULL,intent text NOT NULL,
      digest text NOT NULL,payload jsonb NOT NULL,
      PRIMARY KEY(tenant,subject,revision), UNIQUE(tenant,intent),
      FOREIGN KEY(tenant,subject) REFERENCES nine_review_account(tenant,subject)) ON COMMIT DROP""")

def review_transaction(db,binding,*,base,local,candidate,review,final_check=None,fictional=False):
    require_fixture(db,fictional)
    if not isinstance(binding,dict) or not all(ident(binding.get(k)) for k in ("tenant","subject","intent")) or not callable(review):raise Hold("Invalid fixture binding")
    b,base,local,candidate=copy.deepcopy((binding,base,local,candidate))
    tenant,subject,intent=(b[k] for k in ("tenant","subject","intent"))
    def result(status,revision):return dict(status=status,revision=revision,uploadAuthorized=False,applyAuthorized=False,trainingAuthorized=False,releaseAdmission=False)
    def observed():
        account=db.execute("SELECT identity,control,remote FROM pg_temp.nine_review_account WHERE tenant=%s AND subject=%s FOR UPDATE",(tenant,subject)).fetchone()
        rr=db.execute("SELECT receipt,subject,committed_revision,committed_digest FROM pg_temp.nine_review_receipt WHERE tenant=%s AND intent=%s FOR UPDATE",(tenant,intent)).fetchone()
        if not account or not rr or rr["subject"]!=subject:raise Hold("Account or receipt unavailable")
        return account,rr
    with db.transaction():
        a,rr=observed()
        if a["identity"]!={"subject":subject,"tenant":tenant,"epoch":b.get("epoch"),"verified":True,"fresh":True,"sessionActive":True} or a["control"].get("state")!="not-paused":raise Hold("Session or consent unavailable")
        if rr["receipt"].get("state")=="committed":
            stored=db.execute("SELECT revision,digest,payload FROM pg_temp.nine_review_history WHERE tenant=%s AND subject=%s AND intent=%s",(tenant,subject,intent)).fetchone()
            expected=dict(rr["receipt"],state="open")
            # Recheck all consent-bound fields for a read-only replay. Never commit twice.
            if not stored or stored["revision"]!=rr["committed_revision"] or stored["digest"]!=rr["committed_digest"] or stored["digest"]!=candidate_digest(subject,candidate) or stored["payload"]!=rows(candidate) or expected.get("controlRevision")!=a["control"].get("revision"):raise Hold("Receipt conflict")
            evidence=review(copy.deepcopy(b),copy.deepcopy(base),copy.deepcopy(local),copy.deepcopy(candidate))
            # Only replay the exact previously committed binding, not an invented remote baseline.
            if expected!={k:v for k,v in b.items() if k not in ("scope","recordCount")}|{"state":"open","controlRevision":a["control"]["revision"]}:raise Hold("Replay binding conflict")
            if snapshot_digest(base,subject)!=b.get("baseDigest") or snapshot_digest(local,subject)!=b.get("localDigest") or evidence!={"binding":b,"nativeValid":True,"observedHistoryPreserved":True,"safetyClear":True,"attemptAbsent":True}:raise Hold("Replay review conflict")
            return result("fixture-replay-noop",stored["revision"])
        # Review is an injected fictional proof here, not an actual native engine or user-provided claim.
        evidence=review(copy.deepcopy(b),copy.deepcopy(base),copy.deepcopy(local),copy.deepcopy(candidate))
        v=preflight(b,trusted_identity=a["identity"],trusted_receipt=rr["receipt"],trusted_control=a["control"],trusted_review=evidence,base=base,local=local,remote=a["remote"],candidate=candidate,fictional=True)
        if v["status"]!="transaction-preflight-reviewed":raise Hold("Exact review rejected")
        rev=a["remote"]["revision"]+1
        if not integer(rev):raise Hold("Revision limit")
        payload=rows(candidate);d=candidate_digest(subject,payload)
        db.execute("INSERT INTO pg_temp.nine_review_history VALUES (%s,%s,%s,%s,%s,%s)",(tenant,subject,rev,intent,d,Jsonb(payload)))
        remote=dict(subject=subject,revision=rev,quarantined=False,rows=payload)
        db.execute("UPDATE pg_temp.nine_review_account SET remote=%s WHERE tenant=%s AND subject=%s",(Jsonb(remote),tenant,subject))
        committed=dict(rr["receipt"],state="committed")
        db.execute("UPDATE pg_temp.nine_review_receipt SET receipt=%s,committed_revision=%s,committed_digest=%s WHERE tenant=%s AND intent=%s",(Jsonb(committed),rev,d,tenant,intent))
        if final_check is not None:final_check(db)
        after,receipt=observed()
        if after["identity"]!=a["identity"] or after["control"]!=a["control"] or after["remote"]!=remote or receipt["receipt"]!=committed or receipt["committed_revision"]!=rev or receipt["committed_digest"]!=d:raise Hold("Final transaction recheck failed")
        saved=db.execute("SELECT digest,payload FROM pg_temp.nine_review_history WHERE tenant=%s AND subject=%s AND revision=%s",(tenant,subject,rev)).fetchone()
        if not saved or saved["digest"]!=d or saved["payload"]!=payload:raise Hold("Readback failed")
        return result("fixture-transaction-reviewed",rev)
