"""Initial link candidate; trusted review and provider proof are simulated in CI."""
import copy
from psycopg.types.json import Jsonb
from .contracts import Hold,require
from .provider_identity_candidate import canonical_uuid
from .nine_family_server_preflight import exact,integer,hex_digest,raw_digest
from .initial_nine_link_durable import validate_nine,hash_value
from .history_delta_rehearsal import checkpoint
from .history_shadow_rehearsal import ci_only
from .provider_history_transaction_candidate import resolve,bind,lock_account,require_unbound,identity
FIELDS=("account","identityRevision","consentRevision","epoch","intent","destinationRevision","sourceRevision","sourceDigest","recordCount","retainedLocal","explicit")
def link(db,request,payload,token,config,verify,current,clock,review,*,fictional=False,interrupt=False):
    ci_only()
    require(fictional is True and db.info.dbname=="bfit_synthetic" and db.info.host in ("127.0.0.1","::1"),"local fixture only")
    require(db.execute("SELECT current_user AS role").fetchone()["role"]=="bfit_training_linker","restricted linker required")
    b=copy.deepcopy(request)
    require(exact(b,FIELDS) and canonical_uuid(b["account"]) and all(integer(b[k]) for k in ("identityRevision","consentRevision","epoch","destinationRevision","sourceRevision","recordCount")) and b["destinationRevision"]==0 and b["sourceRevision"]>=1 and isinstance(b["intent"],str) and b["intent"].startswith("fixture-") and len(b["intent"])<=100 and b["explicit"] is True and callable(review),"explicit initial link required")
    require(hex_digest(b["sourceDigest"]) and exact(b["retainedLocal"],("baseline","receipts")) and type(b["retainedLocal"]["baseline"]) is int and b["retainedLocal"]["baseline"]==1 and integer(b["retainedLocal"]["receipts"]) and b["retainedLocal"]["receipts"]<=b["sourceRevision"],"retained source evidence required")
    rows=validate_nine(copy.deepcopy(payload))
    require(len(rows)==b["recordCount"] and raw_digest(rows)==b["sourceDigest"],"source records mismatch")
    a=b["account"];anchor=checkpoint(rows,1)
    def inspect():
        h=db.execute("SELECT revision,generation,digest FROM bfit_training_candidate.head WHERE account_id=%s",(a,)).fetchone()
        receipt=db.execute("SELECT intent,fingerprint,digest,revision FROM bfit_training_candidate.initial_receipt WHERE account_id=%s",(a,)).fetchone()
        if receipt:
            require(receipt==dict(intent=b["intent"],fingerprint=f,digest=anchor["digest"],revision=1),"initial receipt conflict")
            c=db.execute("SELECT revision,digest,body FROM bfit_training_candidate.anchor WHERE account_id=%s AND revision=1",(a,)).fetchone()
            require(h and h["revision"]>=1 and c==dict(revision=1,digest=anchor["digest"],body=anchor) and (h["revision"]!=1 or h["digest"]==anchor["digest"]),"initial receipt readback mismatch")
            return True
        require(h is None,"destination not empty")
        return False
    with db.transaction():
        proof=resolve(token,config,verify,current,clock)
        lock_account(db,a);require_unbound(db);bind(db,proof["sub"],a)
        before=identity(db,proof,b)
        envelope=dict(scope="provider-initial-link-candidate-v1",binding=b,subject=proof["sub"],sessionId=proof["session_id"],payloadDigest=anchor["digest"])
        f=hash_value(envelope)
        if inspect():status="replay-noop"
        else:
            evidence=review(copy.deepcopy(envelope),copy.deepcopy(rows))
            flags=("nativeValid","observedHistoryPreserved","sourceReviewed","safetyClear","attemptAbsent")
            require(exact(evidence,("envelope",)+flags) and evidence["envelope"]==envelope and all(evidence[k] is True for k in flags),"independent native review required")
            db.execute("INSERT INTO bfit_training_candidate.head(account_id,revision,digest) VALUES (%s,1,%s)",(a,anchor["digest"]))
            db.execute("INSERT INTO bfit_training_candidate.anchor(account_id,revision,digest,body) VALUES (%s,1,%s,%s)",(a,anchor["digest"],Jsonb(anchor)))
            if interrupt:raise Hold("intentional initial interruption")
            db.execute("INSERT INTO bfit_training_candidate.initial_receipt(account_id,intent,fingerprint,digest) VALUES (%s,%s,%s,%s)",(a,b["intent"],f,anchor["digest"]))
            require(inspect(),"initial readback failed")
            status="committed"
        after=resolve(token,config,verify,current,clock)
        require(after==proof and identity(db,after,b)==before,"session changed")
        bind(db,"","")
        return dict(status=status,revision=1,digest=anchor["digest"],localRecordsChanged=False,productionEnabled=False)
