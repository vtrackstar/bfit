"""Local provider-compatible append service rehearsal, not a remote endpoint.
Trusted verifier/session and native-review callbacks are synthetic in CI.
Initial seed remains unimplemented; controls use a separate restricted role.
"""
from psycopg.types.json import Jsonb
from .contracts import Hold,require
from .provider_identity_candidate import verify_provider_proof,canonical_uuid
from .nine_family_server_preflight import exact,integer,hex_digest
from .history_delta_rehearsal import apply,replay,checkpoint,INTERVAL
from .history_shadow_rehearsal import ci_only,fingerprint
from .training_sync_snapshot import digest

def resolve(token,config,verify,current,clock):
    p=verify_provider_proof(token,config,verify,clock(),fictional=True)
    require(p is not None,"provider proof required")
    s=current(token)
    require(exact(s,("subject","sessionId","issuer","active","emailVerified","anonymous")) and s["subject"]==p["sub"] and s["sessionId"]==p["session_id"] and s["issuer"]==p["iss"] and s["active"] is True and s["emailVerified"] is True and s["anonymous"] is False,"current verified session required")
    return p

def bind(db,subject,account):
    db.execute("SELECT set_config('bfit.training_subject',%s,true),set_config('bfit.training_account',%s,true)",(subject,account))

def lock_account(db,account):
    db.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,58241029))",(account,))

def require_unbound(db):
    row=db.execute("SELECT coalesce(current_setting('bfit.training_subject',true),'') AS subject,coalesce(current_setting('bfit.training_account',true),'') AS account").fetchone()
    require(row==dict(subject="",account=""),"unexpected preexisting account binding")

def identity(db,p,request):
    row=db.execute("SELECT account_id,auth_subject,lifecycle,revision FROM bfit_account.identity WHERE auth_subject=%s",(p["sub"],)).fetchone()
    require(row and str(row["account_id"])==request["account"] and str(row["auth_subject"])==p["sub"] and row["lifecycle"]=="active" and row["revision"]==request["identityRevision"],"account mapping or lifecycle changed")
    c=db.execute("SELECT enabled,revision,epoch FROM bfit_training_candidate.consent WHERE account_id=%s",(request["account"],)).fetchone()
    require(c and c["enabled"] is True and c["revision"]==request["consentRevision"] and c["epoch"]==request["epoch"],"consent or epoch changed")
    return dict(row),dict(c)

def recover(db,account,rev):
    a=db.execute("SELECT revision,digest,body FROM bfit_training_candidate.anchor WHERE account_id=%s AND revision<=%s ORDER BY revision DESC LIMIT 1",(account,rev)).fetchone()
    require(a and a["revision"]==1+((rev-1)//INTERVAL)*INTERVAL and a["body"]["revision"]==a["revision"],"missing checkpoint")
    if a["revision"]>1:
        e=db.execute("SELECT body,fingerprint,next_digest FROM bfit_training_candidate.event WHERE account_id=%s AND revision=%s",(account,a["revision"])).fetchone()
        require(e and fingerprint(e["body"])==e["fingerprint"] and e["body"]["nextDigest"]==e["next_digest"]==a["digest"],"checkpoint event mismatch")
    es=db.execute("SELECT revision,base_digest,next_digest,body,fingerprint FROM bfit_training_candidate.event WHERE account_id=%s AND revision>%s AND revision<=%s ORDER BY revision LIMIT %s",(account,a["revision"],rev,INTERVAL)).fetchall()
    require([e["revision"] for e in es]==list(range(a["revision"]+1,rev+1)) and all(fingerprint(e["body"])==e["fingerprint"] and e["body"]["baseDigest"]==e["base_digest"] and e["body"]["nextDigest"]==e["next_digest"] for e in es),"event inventory mismatch")
    return replay(a["body"],[e["body"] for e in es],rev,expected_anchor_digest=a["digest"])

def append(db,request,token,config,verify,current,clock,review,*,fictional=False,interrupt=False):
    ci_only()
    require(fictional is True and db.info.dbname=="bfit_synthetic" and db.info.host in ("127.0.0.1","::1"),"local fixture only")
    require(db.execute("SELECT current_user AS role").fetchone()["role"]=="bfit_training_writer","restricted writer required")
    require(exact(request,("account","identityRevision","consentRevision","epoch","generation","intent","expectedRevision","delta","explicit")) and canonical_uuid(request["account"]) and all(integer(request[k]) for k in ("identityRevision","consentRevision","epoch","generation","expectedRevision")) and request["expectedRevision"]>=1 and isinstance(request["intent"],str) and request["intent"].startswith("fixture-") and len(request["intent"])<=100 and request["explicit"] is True and callable(review),"explicit bound request required")
    e=request["delta"];rev=request["expectedRevision"]+1
    require(isinstance(e,dict) and e.get("revision")==rev and hex_digest(e.get("baseDigest")) and hex_digest(e.get("nextDigest")),"invalid delta")
    a=request["account"];intent=request["intent"];f=fingerprint(e)
    with db.transaction():
        p=resolve(token,config,verify,current,clock)
        # All candidate writers and controls share this lock. No production route.
        lock_account(db,a)
        require_unbound(db)
        bind(db,p["sub"],a)
        before=identity(db,p,request)
        h=db.execute("SELECT revision,generation,digest FROM bfit_training_candidate.head WHERE account_id=%s",(a,)).fetchone()
        require(h and h["generation"]==request["generation"],"generation mismatch")
        prior=db.execute("SELECT revision,body,fingerprint FROM bfit_training_candidate.event WHERE account_id=%s AND intent=%s",(a,intent)).fetchone()
        if prior:
            require(prior["revision"]==rev<=h["revision"] and prior["body"]==e and prior["fingerprint"]==f and digest(recover(db,a,rev))==e["nextDigest"],"receipt conflict")
            result="replay-noop"
        else:
            require(h["revision"]==rev-1 and h["digest"]==e["baseDigest"],"stale history")
            old=recover(db,a,rev-1);new=apply(old,e,rev)
            # Callback stands for existing native semantic proof, not a client flag.
            require(review(request,old,new,p) is True,"native review required")
            db.execute("INSERT INTO bfit_training_candidate.event VALUES (%s,%s,%s,%s,%s,%s,%s)",(a,rev,intent,e["baseDigest"],e["nextDigest"],f,Jsonb(e)))
            if (rev-1)%INTERVAL==0:
                c=checkpoint(new,rev)
                db.execute("INSERT INTO bfit_training_candidate.anchor(account_id,revision,digest,body) VALUES (%s,%s,%s,%s)",(a,rev,c["digest"],Jsonb(c)))
            if interrupt:raise Hold("intentional append interruption")
            changed=db.execute("UPDATE bfit_training_candidate.head SET revision=%s,digest=%s WHERE account_id=%s AND revision=%s AND generation=%s AND digest=%s",(rev,e["nextDigest"],a,rev-1,h["generation"],e["baseDigest"]))
            require(changed.rowcount==1 and recover(db,a,rev)==new,"exact readback failed")
            result="committed"
        after=resolve(token,config,verify,current,clock)
        require(after==p and identity(db,after,request)==before,"session changed")
        # New effects must remain authorized through the final transaction fence.
        # Exact committed retries are readback-only and require no new ticket.
        if result=="committed":
            require(review(request,old,new,after) is True,"native review expired or changed")
        bind(db,"","")
        return dict(status=result,revision=rev,digest=e["nextDigest"],productionEnabled=False)
