"""Bounded training-history export candidate. CI only, not complete account export.
Read-only access remains available during pause; deletion review requires separate
privacy handling. No email delivery, download endpoint, or device mutation.
"""
import copy,hmac,hashlib,json
from .contracts import require
from .provider_identity_candidate import canonical_uuid
from .nine_family_server_preflight import exact,integer,hex_digest
from .history_shadow_rehearsal import ci_only,fingerprint
from .provider_history_transaction_candidate import resolve,lock_account,require_unbound,bind,recover
from .training_sync_snapshot import digest
FIELDS=("account","identityRevision","consentRevision","epoch","explicit")
TTL=120
BOUND=9*1024*1024

def owner(db,p,b):
    a=db.execute("SELECT account_id,auth_subject,lifecycle,revision FROM bfit_account.identity WHERE account_id=%s AND auth_subject=%s",(b["account"],p["sub"])).fetchone()
    require(a and str(a["account_id"])==b["account"] and str(a["auth_subject"])==p["sub"] and a["lifecycle"] in ("active","paused"),"export account requires review")
    c=db.execute("SELECT enabled,revision,epoch FROM bfit_training_candidate.consent WHERE account_id=%s",(b["account"],)).fetchone()
    require(c and a["revision"]==b["identityRevision"] and c["revision"]==b["consentRevision"] and c["epoch"]==b["epoch"],"export revision changed")
    return dict(a),dict(c)

def page(db,request,token,config,verify,current,clock,secret,*,cursor=None,fictional=False):
    ci_only()
    require(fictional is True and db.info.dbname=="bfit_synthetic" and db.info.host in ("127.0.0.1","::1"),"local fixture only")
    require(db.execute("SELECT current_user AS role").fetchone()["role"]=="bfit_training_reader","restricted reader required")
    b=copy.deepcopy(request)
    require(exact(b,FIELDS) and canonical_uuid(b["account"]) and all(integer(b[k]) for k in ("identityRevision","consentRevision","epoch")) and b["explicit"] is True and isinstance(secret,bytes) and len(secret)>=32,"explicit export required")
    def sign(v):
        return hmac.new(secret,json.dumps(v,sort_keys=True,separators=(",",":"),allow_nan=False).encode(),hashlib.sha256).hexdigest()
    with db.transaction():
        p=resolve(token,config,verify,current,clock);now=clock()
        require(integer(now),"invalid clock")
        a=b["account"];lock_account(db,a);require_unbound(db);bind(db,p["sub"],a)
        before=owner(db,p,b)
        h=db.execute("SELECT revision,generation,digest FROM bfit_training_candidate.head WHERE account_id=%s",(a,)).fetchone()
        require(h and integer(h["revision"]) and h["revision"]>=1 and integer(h["generation"]) and hex_digest(h["digest"]),"history unavailable")
        binding=dict(scope="provider-training-export-v1",account=a,subject=p["sub"],sessionId=p["session_id"],identityRevision=b["identityRevision"],consentRevision=b["consentRevision"],epoch=b["epoch"],generation=h["generation"],highWater=h["revision"],highDigest=h["digest"])
        if cursor is None:
            v=dict(binding,after=0,afterDigest=None,issued=now,expires=now+TTL)
        else:
            require(exact(cursor,("body","mac")) and hex_digest(cursor["mac"]),"invalid export cursor")
            v=cursor["body"]
            require(exact(v,tuple(binding)+("after","afterDigest","issued","expires")) and all(v[k]==binding[k] for k in binding) and all(integer(v[k]) for k in ("after","issued","expires")) and 1<=v["after"]<v["highWater"] and hex_digest(v["afterDigest"]) and v["issued"]<=now<=v["expires"] and v["expires"]-v["issued"]==TTL and hmac.compare_digest(cursor["mac"],sign(v)),"invalid or expired export cursor")
        rev=v["after"]+1
        rows=recover(db,a,rev);d=digest(rows)
        if rev==1:
            receipt=db.execute("SELECT revision,digest,fingerprint FROM bfit_training_candidate.initial_receipt WHERE account_id=%s",(a,)).fetchone()
            require(receipt and receipt["revision"]==1 and receipt["digest"]==d and hex_digest(receipt["fingerprint"]),"initial receipt mismatch")
        else:
            e=db.execute("SELECT base_digest,next_digest,body,fingerprint FROM bfit_training_candidate.event WHERE account_id=%s AND revision=%s",(a,rev)).fetchone()
            require(e and e["base_digest"]==v["afterDigest"] and e["body"]["baseDigest"]==e["base_digest"] and e["body"]["nextDigest"]==e["next_digest"]==d and fingerprint(e["body"])==e["fingerprint"],"export receipt chain mismatch")
            require(digest(recover(db,a,rev-1))==v["afterDigest"],"export predecessor mismatch")
        require(rev!=h["revision"] or d==h["digest"],"export head mismatch")
        record=dict(revision=rev,digest=d,payload=rows)
        require(len(json.dumps(record,ensure_ascii=False,separators=(",",":")).encode())<=BOUND,"export response budget")
        require(resolve(token,config,verify,current,clock)==p and owner(db,p,b)==before and clock()<=v["expires"],"export session or cursor changed")
        bind(db,"","")
        nxt=dict(v,after=rev,afterDigest=d)
        return dict(format="fictional-provider-training-history-v1",scope="synchronized-training-history-only",record=record,nextCursor=None if rev==h["revision"] else dict(body=nxt,mac=sign(nxt)),highWater=h["revision"],traversalComplete=rev==h["revision"],completeAccountExport=False,localRecordsChanged=False,productionEnabled=False)
