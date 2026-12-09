"""Rollback-only provider lifecycle candidate. No real account deletion."""
from .contracts import Hold,require
from .provider_identity_candidate import canonical_uuid
from .nine_family_server_preflight import exact,integer
from .history_shadow_rehearsal import ci_only
from .provider_history_transaction_candidate import resolve,bind,lock_account,require_unbound

def state(db,account,subject):
    a=db.execute("SELECT account_id,auth_subject,lifecycle,revision FROM bfit_account.identity WHERE account_id=%s AND auth_subject=%s",(account,subject)).fetchone()
    require(a and str(a["account_id"])==account and str(a["auth_subject"])==subject,"account mapping changed")
    c=db.execute("SELECT enabled,revision,epoch FROM bfit_training_candidate.consent WHERE account_id=%s",(account,)).fetchone()
    require(c,"consent unavailable")
    return dict(lifecycle=a["lifecycle"],identityRevision=a["revision"],consentRevision=c["revision"],epoch=c["epoch"],enabled=c["enabled"])

def control(db,request,token,config,verify,current,clock,review,*,fictional=False,interrupt=False):
    ci_only()
    require(fictional is True and db.info.dbname=="bfit_synthetic" and db.info.host in ("127.0.0.1","::1"),"local fixture only")
    require(db.execute("SELECT current_user AS role").fetchone()["role"]=="bfit_training_controller","restricted controller required")
    require(exact(request,("account","identityRevision","consentRevision","epoch","operation","explicit")) and canonical_uuid(request["account"]) and all(integer(request[k]) for k in ("identityRevision","consentRevision","epoch")) and request["operation"] in ("pause","resume","enable-sync","request-deletion") and request["explicit"] is True,"explicit bound control required")
    a=request["account"];op=request["operation"]
    with db.transaction():
        p=resolve(token,config,verify,current,clock)
        lock_account(db,a);require_unbound(db);bind(db,p["sub"],a)
        before=state(db,a,p["sub"])
        require(all(before[k]==request[k] for k in ("identityRevision","consentRevision","epoch")),"stale control revision")
        require(before["lifecycle"]!="deletion-review","deletion review fenced")
        if op=="pause":
            require(before["lifecycle"]=="active","account not active")
            life,enabled="paused",False
        elif op=="resume":
            require(before["lifecycle"]=="paused","account not paused")
            life,enabled="active",False
        elif op=="enable-sync":
            require(before["lifecycle"]=="active" and before["enabled"] is False,"sync cannot be enabled")
            require(callable(review) and review(request,p,before) is True,"fresh consent review required")
            life,enabled="active",True
        else:
            life,enabled="deletion-review",False
        expected=dict(lifecycle=life,enabled=enabled,identityRevision=before["identityRevision"]+1,consentRevision=before["consentRevision"]+1,epoch=before["epoch"]+1)
        require(all(integer(expected[k]) for k in ("identityRevision","consentRevision","epoch")),"control revision exhausted")
        u=db.execute("UPDATE bfit_account.identity SET lifecycle=%s,revision=%s WHERE account_id=%s AND revision=%s",(life,expected["identityRevision"],a,before["identityRevision"]))
        require(u.rowcount==1,"identity compare-and-set failed")
        if interrupt:raise Hold("intentional control interruption")
        c=db.execute("UPDATE bfit_training_candidate.consent SET enabled=%s,revision=%s,epoch=%s WHERE account_id=%s AND revision=%s AND epoch=%s",(enabled,expected["consentRevision"],expected["epoch"],a,before["consentRevision"],before["epoch"]))
        require(c.rowcount==1 and state(db,a,p["sub"])==expected,"control compare-and-set failed")
        require(resolve(token,config,verify,current,clock)==p,"session changed")
        bind(db,"","")
        return dict(**expected,deleted=False,localRecordsChanged=False,productionEnabled=False)

def initialize_consent(db,request,token,config,verify,current,clock,*,fictional=False,interrupt=False):
    """Enrollment alone never enables synchronization; no training payload accepted."""
    ci_only()
    require(fictional is True and db.info.dbname=="bfit_synthetic" and db.info.host in ("127.0.0.1","::1"),"local fixture only")
    require(db.execute("SELECT current_user AS role").fetchone()["role"]=="bfit_training_controller","restricted controller required")
    require(exact(request,("account","identityRevision")) and canonical_uuid(request["account"]) and type(request["identityRevision"]) is int and request["identityRevision"]==1,"initial consent metadata only")
    a=request["account"]
    with db.transaction():
        p=resolve(token,config,verify,current,clock)
        lock_account(db,a);require_unbound(db);bind(db,p["sub"],a)
        i=db.execute("SELECT account_id,auth_subject,lifecycle,revision FROM bfit_account.identity WHERE account_id=%s AND auth_subject=%s",(a,p["sub"])).fetchone()
        require(i and i["lifecycle"]=="active" and i["revision"]==1,"new active account required")
        c=db.execute("SELECT enabled,revision,epoch FROM bfit_training_candidate.consent WHERE account_id=%s",(a,)).fetchone()
        expected=dict(enabled=False,revision=0,epoch=1)
        if c:
            require(c==expected,"existing consent requires review")
            status="replay-noop"
        else:
            db.execute("INSERT INTO bfit_training_candidate.consent(account_id,enabled,revision,epoch) VALUES (%s,false,0,1)",(a,))
            if interrupt:raise Hold("intentional consent initialization interruption")
            status="initialized"
        require(state(db,a,p["sub"])==dict(lifecycle="active",identityRevision=1,consentRevision=0,epoch=1,enabled=False),"initial consent readback mismatch")
        require(resolve(token,config,verify,current,clock)==p,"session changed")
        bind(db,"","")
        return dict(status=status,enabled=False,identityRevision=1,consentRevision=0,epoch=1,productionEnabled=False)
