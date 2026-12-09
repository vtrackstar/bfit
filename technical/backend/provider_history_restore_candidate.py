"""Fictional provider restore review. Never writes a device or grants training.
Trusted observation/native proof callbacks remain synthetic.
"""
import copy,json,secrets
from psycopg.types.json import Jsonb
from .contracts import require
from .provider_identity_candidate import canonical_uuid
from .nine_family_server_preflight import exact,integer,hex_digest,ident
from .history_shadow_rehearsal import ci_only
from .provider_history_transaction_candidate import resolve,lock_account,require_unbound,bind,identity,recover
from .training_sync_snapshot import digest
from .initial_nine_link_durable import hash_value
FIELDS=("account","identityRevision","consentRevision","epoch","generation","revision","digest","device","observationDigest")
BOUND=9*1024*1024

def observe(db,request,token,config,verify,current,clock,destination,review,*,fictional=False):
    ci_only()
    require(fictional is True and db.info.dbname=="bfit_synthetic" and db.info.host in ("127.0.0.1","::1"),"local fixture only")
    require(db.execute("SELECT current_user AS role").fetchone()["role"]=="bfit_training_reader","restricted reader required")
    b=copy.deepcopy(request)
    require(exact(b,FIELDS) and canonical_uuid(b["account"]) and all(integer(b[k]) for k in ("identityRevision","consentRevision","epoch","generation","revision")) and b["revision"]>=1 and hex_digest(b["digest"]) and ident(b["device"]) and hex_digest(b["observationDigest"]),"bound restore request required")
    def inspect_destination():
        d=destination()
        require(d==dict(device=b["device"],authority="missing",legacy="verified-empty",existingRecordsDeclaration="no-known-earlier-records",observationDigest=b["observationDigest"]),"destination requires review")
    with db.transaction():
        p=resolve(token,config,verify,current,clock)
        a=b["account"];lock_account(db,a);require_unbound(db);bind(db,p["sub"],a)
        before=identity(db,p,b);inspect_destination()
        h=db.execute("SELECT revision,generation,digest FROM bfit_training_candidate.head WHERE account_id=%s",(a,)).fetchone()
        require(h==dict(revision=b["revision"],generation=b["generation"],digest=b["digest"]),"restore head changed")
        receipt=db.execute("SELECT revision,digest,fingerprint FROM bfit_training_candidate.initial_receipt WHERE account_id=%s",(a,)).fetchone()
        require(receipt and receipt["revision"]==1 and hex_digest(receipt["fingerprint"]) and digest(recover(db,a,1))==receipt["digest"],"initial receipt unavailable")
        rows=recover(db,a,h["revision"])
        require(digest(rows)==h["digest"],"restore digest mismatch")
        require(len(json.dumps(rows,ensure_ascii=False,separators=(",",":")).encode())<=BOUND,"restore response budget")
        envelope=dict(scope="provider-empty-device-review-v1",binding=b,subject=p["sub"],sessionId=p["session_id"],recordCount=len(rows))
        require(callable(review) and review(copy.deepcopy(envelope),copy.deepcopy(rows)) is True,"native restore review required")
        inspect_destination()
        require(resolve(token,config,verify,current,clock)==p and identity(db,p,b)==before,"restore session changed")
        bind(db,"","")
        return envelope,rows

def preview(db,request,*args,clock,fictional=False,**kwargs):
    # One pending review per account. Replacing it invalidates old handles.
    # Keep the observation, metadata write and account lock in one transaction.
    issued=clock()
    with db.transaction():
        envelope,_=observe(db,request,*args,clock=clock,fictional=fictional,**kwargs)
        require(integer(issued) and 0<=clock()-issued<=120,"restore review expired")
        body=dict(envelope=envelope,issuedAt=issued,nonce=secrets.token_hex(32))
        handle=hash_value(body)
        a=envelope["binding"]["account"]
        require_unbound(db);bind(db,envelope["subject"],a)
        db.execute("""INSERT INTO bfit_training_candidate.restore_review(account_id,review_digest,body,consumed)
            VALUES (%s,%s,%s,false) ON CONFLICT(account_id) DO UPDATE
            SET review_digest=EXCLUDED.review_digest,body=EXCLUDED.body,consumed=false""",(a,handle,Jsonb(body)))
        bind(db,"","")
        return dict(envelope=envelope,issuedAt=issued,reviewDigest=handle)

def confirm(db,request,handle,consent,token,config,verify,current,*,clock,fictional=False,**kwargs):
    ci_only()
    require(fictional is True and db.info.dbname=="bfit_synthetic" and db.info.host in ("127.0.0.1","::1"),"local fixture only")
    require(db.execute("SELECT current_user AS role").fetchone()["role"]=="bfit_training_reader","restricted reader required")
    require(exact(request,FIELDS) and canonical_uuid(request["account"]) and hex_digest(handle),"restore review expired or changed")
    require(consent==dict(reviewDigest=handle,explicit=True) and consent["explicit"] is True,"explicit restore consent required")
    a=request["account"]
    with db.transaction():
        proof=resolve(token,config,verify,current,clock)
        lock_account(db,a);require_unbound(db);bind(db,proof["sub"],a)
        before=identity(db,proof,request)
        row=db.execute("SELECT review_digest,body,consumed FROM bfit_training_candidate.restore_review WHERE account_id=%s FOR UPDATE",(a,)).fetchone()
        require(row and row["review_digest"]==handle and row["consumed"] is False,"restore review unavailable or consumed")
        prior=row["body"]
        require(exact(prior,("envelope","issuedAt","nonce")) and integer(prior["issuedAt"]) and 0<=clock()-prior["issuedAt"]<=120 and hash_value(prior)==handle,"restore review expired or changed")
        require(prior["envelope"]["binding"]==request and prior["envelope"]["subject"]==proof["sub"] and prior["envelope"]["sessionId"]==proof["session_id"],"restore review changed")
        bind(db,"","")
        envelope,rows=observe(db,request,token,config,verify,current,clock,fictional=fictional,**kwargs)
        require(envelope==prior["envelope"] and 0<=clock()-prior["issuedAt"]<=120,"restore review changed")
        bind(db,proof["sub"],a)
        require(resolve(token,config,verify,current,clock)==proof and identity(db,proof,request)==before,"restore session changed")
        changed=db.execute("UPDATE bfit_training_candidate.restore_review SET consumed=true WHERE account_id=%s AND review_digest=%s AND consumed=false",(a,handle))
        require(changed.rowcount==1,"restore review unavailable or consumed")
        bind(db,"","")
        return dict(status="fictional-restore-reviewed",record=dict(revision=request["revision"],digest=request["digest"],payload=rows),localRecordsChanged=False,restoreAuthorized=False,applyAuthorized=False,trainingAuthorized=False,productionEnabled=False)
