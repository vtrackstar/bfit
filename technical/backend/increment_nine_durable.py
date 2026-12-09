"""Local-only incremental transaction, reusing existing manifest/blob storage.
Bounded repeated increments: one explicitly scoped native history addition per revision.
No live endpoint, provider authority or local device writes.
"""
import copy,json
from .store import connect
from .private_http import ident
from .training_sync_control import require_sync
from .training_sync_snapshot import digest,write_manifest,materialize
from .initial_nine_link_durable import PREFIX,require,validate_nine,hash_value
from .nine_family_server_preflight import exact,integer,hex_digest,snapshot_digest,candidate_digest
from .milestone_increment_structure import review_milestone_structure
FIELDS=("subject","scope","baseRevision","remoteRevision","sourceRevision","sourceDigest","baseDigest","localDigest","candidateDigest","activationDigest","recordCount")
KEY="bfit.conditioning.public.v1"
MAX_REVISIONS=64
SCOPES={
    KEY:"restored-conditioning-outside-append-v1",
    "bfit-50plus-v1":"restored-50plus-review-append-v1",
    "bfit-glutes-v1":"restored-glutes-review-append-v1",
    "bfit-weekend-warrior-v1":"restored-weekend-completed-append-v1",
    "bfit-mobility-draft-v1":"restored-mobility-stable-practice-v1",
}

MILESTONE_SCOPES={
    "bfit-first-pushup-v1":"restored-pushup-session-v1",
    "bfit-first-pullup-v1":"restored-pullup-session-v1",
    "bfit-first-pistol-squat-v1":"restored-pistol-journal-v1",
    "bfit-first-5k-dev-v1":"restored-5k-finalized-session-v1",
}
ALL_SCOPES={**SCOPES,**MILESTONE_SCOPES}

def continuity(old,new,*,scope=None):
    a,b=dict(old),dict(new)
    require(a.keys()==b.keys(),"native inventory changed")
    changed=[k for k in a if a[k]!=b[k]]
    require(len(changed)==1 and changed[0] in ALL_SCOPES,"one qualified family change required")
    key=changed[0];kind=ALL_SCOPES[key]
    require(scope is None or scope==kind,"native change scope mismatch")
    if key in MILESTONE_SCOPES:
        review_milestone_structure(old,new)
        return kind
    x,y=json.loads(a[key]),json.loads(b[key])
    if key=="bfit-mobility-draft-v1":
        require(isinstance(x,dict) and isinstance(y,dict) and x.get("version")==y.get("version")==2 and x.get("safetyHold") is None and y.get("safetyHold") is None,"stable mobility routine required")
        changes=[]
        for field in ("plan","archive"):
            a,b=x.get(field),y.get(field)
            require(isinstance(a,list) and isinstance(b,list) and len(a)==len(b)<=200,"movement inventory changed")
            seen=set();changed_entries=[]
            for old,new in zip(a,b):
                require(isinstance(old,dict) and isinstance(new,dict),"invalid movement")
                ident=(old.get("key"),old.get("side"))
                require(isinstance(ident[0],str) and ident[1] in ("left","right","both") and ident not in seen and ident==(new.get("key"),new.get("side")),"movement identity changed")
                seen.add(ident)
                if hash_value(old)==hash_value(new):continue
                h,j=old.get("history"),new.get("history")
                require(isinstance(h,list) and isinstance(j,list) and len(j)==len(h)+1 and hash_value(j[:-1])==hash_value(h),"exact prior mobility history required")
                e=j[-1]
                require(isinstance(e,dict) and e.get("result")=="comfortable" and e.get("recovered") is False and isinstance(e.get("date"),str) and e.get("level")==old.get("level") and e.get("reps")==old.get("reps") and old.get("paused") is False and new.get("paused") is False and not e.get("interrupted"),"stable comfortable practice required")
                from datetime import datetime
                try:
                    date=datetime.fromisoformat(e["date"].replace("Z","+00:00"))
                    require(date.tzinfo is not None and all(isinstance(v.get("date"),str) and v["date"][:10]!=e["date"][:10] for v in h),"duplicate or invalid practice date")
                except (ValueError,TypeError,AttributeError):require(False,"invalid practice date")
                expected=dict(old,history=j,recheck=False,streak=0,budgetDeferred=False)
                unchanged=dict(old,history=j)
                require(hash_value(new) in (hash_value(expected),hash_value(unchanged)),"mobility progression requires separate review")
                new.clear();new.update(old)
                changed_entries.append((ident,hash_value(e)))
            require(len(changed_entries)==1,"one mobility movement required")
            changes.append(changed_entries[0])
        require(changes[0]==changes[1] and hash_value(x)==hash_value(y),"plan and archive must preserve the same practice")
        return kind
    if key=="bfit-weekend-warrior-v1":
        require(isinstance(x,dict) and isinstance(y,dict) and isinstance(x.get("logs"),dict) and isinstance(y.get("logs"),dict),"native logs required")
        prior=x["logs"];after=y["logs"]
        import re
        changed=[k for k in after if k not in prior or hash_value(after[k])!=hash_value(prior[k])]
        require(len(changed)==1 and set(prior)<=set(after),"one completion and exact prior logs required")
        k=changed[0];entry=after[k]
        require(re.fullmatch(r"[1-4]-[0-2]",k) and isinstance(entry,dict) and entry.get("done") is True and not entry.get("interrupted"),"completed native session required")
        if k in prior:
            old=prior[k]
            require(isinstance(old,dict) and old.get("done") is False and old.get("note")=="" and not old.get("interrupted") and hash_value({a:v for a,v in old.items() if a!="done"})==hash_value({a:v for a,v in entry.items() if a!="done"}),"only existing blank session completion allowed")
        y["logs"]=prior
        require(hash_value(x)==hash_value(y),"other training state changed")
        return kind
    if key!=KEY:
        # Same conservative policy as native routine review, narrowed to
        # exactly one new check-in. No record edits, deletes or new plan state.
        require(isinstance(x,dict) and isinstance(y,dict) and isinstance(x.get("reviews"),dict) and isinstance(y.get("reviews"),dict),"native reviews required")
        prior=x["reviews"];after=y["reviews"]
        require(len(after)==len(prior)+1 and all(k in after and hash_value(after[k])==hash_value(v) for k,v in prior.items()),"exact prior check-ins required")
        y["reviews"]=prior
        require(hash_value(x)==hash_value(y),"other training state changed")
        return kind
    try:
        prior=x["app"]["history"]["external"];after=y["app"]["history"]["external"]
        require(isinstance(prior,list) and isinstance(after,list) and len(after)==len(prior)+1 and after[:-1]==prior,"outside activity prefix required")
        old_revision=x["app"]["revision"];new_revision=y["app"]["revision"]
        require(integer(old_revision) and integer(new_revision) and new_revision==old_revision+1,"native program revision must advance once")
        y["app"]["history"]["external"]=prior
        y["app"]["revision"]=old_revision
        require(hash_value(x)==hash_value(y),"other training state changed")
    except (KeyError,TypeError,ValueError) as e:
        from .contracts import Hold
        raise Hold("invalid Conditioning history") from e
    return kind

def commit_increment(binding,payload,*,tenant,epoch,intent,control_revision,issued_at,expires_at,clock,session_guard,trusted_review,explicit=False,fictional=False,trusted_milestone_replay=None):
    require(fictional is True and explicit is True and all(callable(f) for f in (clock,session_guard,trusted_review)),"explicit fictional review required")
    b=copy.deepcopy(binding)
    require(exact(b,FIELDS) and ident(b["subject"]) and ident(tenant) and ident(intent) and not intent.startswith(PREFIX) and b["scope"] in ALL_SCOPES.values(),"invalid increment binding")
    require(all(integer(b[k]) for k in ("baseRevision","remoteRevision","sourceRevision","recordCount")) and 1<=b["baseRevision"]==b["remoteRevision"]<MAX_REVISIONS and b["sourceRevision"]>1 and all(hex_digest(b[k]) for k in ("sourceDigest","baseDigest","localDigest","candidateDigest","activationDigest")),"invalid revision evidence")
    require(all(integer(v) for v in (epoch,control_revision,issued_at,expires_at)) and 0<expires_at-issued_at<=120000,"invalid review lifetime")
    owner=b["subject"];base_revision=b["baseRevision"];next_revision=base_revision+1;p=validate_nine(copy.deepcopy(payload));d=digest(p)
    require(len(p)==b["recordCount"] and candidate_digest(owner,p)==b["candidateDigest"] and snapshot_digest(dict(subject=owner,revision=next_revision,quarantined=False,rows=p),owner)==b["localDigest"],"candidate mismatch")
    rid=PREFIX+hash_value(["increment-v1",tenant,owner,intent])[:48]
    envelope=dict(scope="bfit-nine-increment-v1",binding=b,tenant=tenant,epoch=epoch,intent=intent,controlRevision=control_revision,issuedAt=issued_at,expiresAt=expires_at)
    values=(hash_value(envelope),b["localDigest"],b["baseDigest"])
    identity=dict(subject=owner,tenant=tenant,epoch=epoch,verified=True,fresh=True,sessionActive=True)
    def guard(db):
        now=clock();a=session_guard(db)
        require(integer(now) and issued_at<=now<=expires_at and a==identity and type(a["epoch"]) is int and all(a[k] is True for k in ("verified","fresh","sessionActive")),"session or review expired")
        require_sync(db,tenant,owner)
        c=db.execute("SELECT revision FROM bfit_synthetic.app_training_sync_control WHERE tenant=%s AND owner_id=%s",(tenant,owner)).fetchone()
        require((c["revision"] if c else 0)==control_revision,"control changed")
    def lock(db):
        db.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,58241009))",(tenant,));guard(db)
    def inspect(db):
        require(not db.execute("SELECT 1 FROM bfit_synthetic.app_training_sync_snapshot WHERE tenant=%s AND owner_id=%s LIMIT 1",(tenant,owner)).fetchone(),"legacy history requires review")
        # Bounded metadata inventory only; materialize the exact parent and
        # target, not every historical payload, on each incremental write.
        manifests=db.execute("SELECT revision,intent,digest FROM bfit_synthetic.app_training_sync_manifest WHERE tenant=%s AND owner_id=%s ORDER BY revision LIMIT %s",(tenant,owner,MAX_REVISIONS+1)).fetchall()
        require(manifests and len(manifests)<=MAX_REVISIONS and [m["revision"] for m in manifests]==list(range(1,len(manifests)+1)) and all(m["intent"].startswith(PREFIX) for m in manifests),"invalid account history scope")
        require(len(manifests)>=base_revision,"base unavailable")
        parent=manifests[base_revision-1]
        parent_receipt=db.execute("SELECT state,local_digest FROM bfit_synthetic.app_training_sync_receipt WHERE tenant=%s AND owner_id=%s AND intent=%s",(tenant,owner,parent["intent"])).fetchone()
        require(parent_receipt and parent_receipt["state"]=="committed","parent receipt unavailable")
        previous=materialize(db,tenant,owner,parent,validator=validate_nine)["payload"]
        require(snapshot_digest(dict(subject=owner,revision=base_revision,quarantined=False,rows=previous),owner)==b["baseDigest"],"base digest changed")
        if base_revision>1:require(parent_receipt["local_digest"]==b["baseDigest"],"parent receipt mismatch")
        continuity(previous,p,scope=b["scope"])
        r=db.execute("SELECT * FROM bfit_synthetic.app_training_sync_receipt WHERE tenant=%s AND intent=%s",(tenant,rid)).fetchone()
        if r:
            require(r["owner_id"]==owner and r["state"]=="committed" and tuple(r[k] for k in ("base_digest","local_digest","remote_digest"))==values and len(manifests)>=next_revision,"receipt conflict")
            m=manifests[next_revision-1]
            require(m["revision"]==next_revision and m["intent"]==rid and m["digest"]==d and materialize(db,tenant,owner,m,validator=validate_nine)["payload"]==p,"increment readback mismatch")
            return True,previous
        require(len(manifests)==base_revision,"stale device; newer account history exists")
        require(not db.execute("SELECT 1 FROM bfit_synthetic.app_training_sync_receipt WHERE tenant=%s AND owner_id=%s AND state='open'",(tenant,owner)).fetchone(),"pending receipt requires review")
        return False,previous
    def result(status):return dict(status=status,revision=next_revision,uploadAuthorized=False,restoreAuthorized=False,applyAuthorized=False,trainingAuthorized=False,releaseAdmission=False)
    with connect() as db,db.transaction():
        lock(db);replay,prior=inspect(db)
        if replay:return result("fictional-increment-replay-noop")
    proof=trusted_review(copy.deepcopy(envelope),copy.deepcopy(prior),copy.deepcopy(p))
    require(exact(proof,("envelope","nativeValid","observedHistoryPreserved","sourceReviewed","safetyClear","attemptAbsent")) and proof["envelope"]==envelope and all(proof[k] is True for k in ("nativeValid","observedHistoryPreserved","sourceReviewed","safetyClear","attemptAbsent")),"independent native proof required")
    if b["scope"] in MILESTONE_SCOPES.values():
        require(callable(trusted_milestone_replay),"independent milestone replay adapter required")
        key=next(k for k,v in MILESTONE_SCOPES.items() if v==b["scope"])
        evidence=trusted_milestone_replay(copy.deepcopy(envelope),dict(prior)[key],dict(p)[key])
        require(exact(evidence,("envelope","key","priorDigest","nextDigest","nativeReplayVerified","safetyClear","attemptAbsent")) and evidence["envelope"]==envelope and evidence["key"]==key and evidence["priorDigest"]==hash_value(dict(prior)[key]) and evidence["nextDigest"]==hash_value(dict(p)[key]) and all(evidence[k] is True for k in ("nativeReplayVerified","safetyClear","attemptAbsent")),"independent milestone replay evidence mismatch")
    with connect() as db,db.transaction():
        lock(db);replay,current=inspect(db)
        if replay:return result("fictional-increment-replay-noop")
        require(current==prior,"base changed")
        db.execute("INSERT INTO bfit_synthetic.app_training_sync_receipt VALUES (%s,%s,%s,%s,%s,%s,'open')",(tenant,owner,rid,*values))
        write_manifest(db,tenant,owner,next_revision,rid,d,p)
        changed=db.execute("UPDATE bfit_synthetic.app_training_sync_receipt SET state='committed' WHERE tenant=%s AND owner_id=%s AND intent=%s AND state='open'",(tenant,owner,rid))
        require(changed.rowcount==1,"receipt transition failed");guard(db)
        require(inspect(db)[0],"exact readback failed")
        return result("fictional-increment-committed")


def resolve_increment_checkpoint(envelope,*,tenant,owner,session_guard,fictional=False):
    """Reconstruct a review-only checkpoint from an exact prior commit envelope.
    The envelope is untrusted input until its digest matches the durable receipt.
    No schema expansion, raw history response or production authority.
    """
    require(fictional is True and ident(tenant) and ident(owner) and callable(session_guard),"fictional owner review required")
    e=copy.deepcopy(envelope)
    require(exact(e,("scope","binding","tenant","epoch","intent","controlRevision","issuedAt","expiresAt")) and e["scope"]=="bfit-nine-increment-v1" and e["tenant"]==tenant and ident(e["intent"]) and not e["intent"].startswith(PREFIX),"invalid checkpoint envelope")
    b=e["binding"]
    require(exact(b,FIELDS) and b["subject"]==owner and b["scope"] in ALL_SCOPES.values(),"invalid checkpoint binding")
    require(all(integer(b[k]) for k in ("baseRevision","remoteRevision","sourceRevision","recordCount")) and 1<=b["baseRevision"]==b["remoteRevision"]<MAX_REVISIONS and b["sourceRevision"]>1 and all(hex_digest(b[k]) for k in ("sourceDigest","baseDigest","localDigest","candidateDigest","activationDigest")),"invalid checkpoint evidence")
    require(all(integer(e[k]) for k in ("epoch","controlRevision","issuedAt","expiresAt")) and 0<e["expiresAt"]-e["issuedAt"]<=120000,"invalid checkpoint envelope")
    revision=b["baseRevision"]+1
    rid=PREFIX+hash_value(["increment-v1",tenant,owner,e["intent"]])[:48]
    def guard(db):
        a=session_guard(db)
        require(exact(a,("subject","tenant","epoch","verified","fresh","sessionActive")) and a["subject"]==owner and a["tenant"]==tenant and integer(a["epoch"]) and all(a[k] is True for k in ("verified","fresh","sessionActive")),"owner session required")
        require_sync(db,tenant,owner)
        return a.copy()
    with connect() as db,db.transaction():
        db.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,58241009))",(tenant,))
        identity=guard(db)
        require(not db.execute("SELECT 1 FROM bfit_synthetic.app_training_sync_snapshot WHERE tenant=%s AND owner_id=%s LIMIT 1",(tenant,owner)).fetchone(),"legacy history requires review")
        manifests=db.execute("SELECT revision,intent,digest FROM bfit_synthetic.app_training_sync_manifest WHERE tenant=%s AND owner_id=%s ORDER BY revision LIMIT %s",(tenant,owner,MAX_REVISIONS+1)).fetchall()
        require(len(manifests)==revision and [m["revision"] for m in manifests]==list(range(1,revision+1)) and all(m["intent"].startswith(PREFIX) for m in manifests),"checkpoint is not current")
        m=manifests[-1]
        require(m["intent"]==rid,"checkpoint intent mismatch")
        r=db.execute("SELECT state,base_digest,local_digest,remote_digest FROM bfit_synthetic.app_training_sync_receipt WHERE tenant=%s AND owner_id=%s AND intent=%s",(tenant,owner,rid)).fetchone()
        require(r and r["state"]=="committed" and (r["base_digest"],r["local_digest"],r["remote_digest"])==(hash_value(e),b["localDigest"],b["baseDigest"]),"checkpoint receipt mismatch")
        p=materialize(db,tenant,owner,m,validator=validate_nine)["payload"]
        prior=materialize(db,tenant,owner,manifests[-2],validator=validate_nine)["payload"]
        require(len(p)==b["recordCount"] and candidate_digest(owner,p)==b["candidateDigest"] and snapshot_digest(dict(subject=owner,revision=revision,quarantined=False,rows=p),owner)==b["localDigest"] and snapshot_digest(dict(subject=owner,revision=revision-1,quarantined=False,rows=prior),owner)==b["baseDigest"],"checkpoint readback mismatch")
        continuity(prior,p,scope=b["scope"])
        require(guard(db)==identity,"session changed")
        return dict(subject=owner,revision=revision,snapshotDigest=b["localDigest"],activationDigest=b["activationDigest"],sourceRevision=b["sourceRevision"],sourceDigest=b["sourceDigest"],state="committed")
