"""Bind trusted full-source review to an exact initial-link command.

Private server candidate. Claims and consent must be supplied by a separately
qualified authenticated session/explicit confirmation handler, never accepted
as caller proof. Native review callback is a configured trusted dependency.
This prepares evidence only; SQL independently enforces live account and
consent. No device provenance, restore, or upload authority is asserted.
"""
import json,time,uuid
from .customer_native_replay_review import canonical,strict,sha,digest,KEYS,ReviewHold

CLAIMS={"sub","session_id","iss","aud","role","is_anonymous","iat","exp"}
CONSENT={"subject","session","account","request","identityRevision","consentRevision","epoch","sourceRevision","sourceDigest","nextDigest","explicit"}
PROOF={"status","subject","sourceRevision","sourceDigest","nextRaw","nextDigest","recordCount","retainedLocal","uploadAuthorized","restoreAuthorized","releaseAdmission"}

def need(v):
    if not v:raise ReviewHold("initial link review held")
def fields(v,keys):return isinstance(v,dict) and set(v)==set(keys)
def uint(v):return type(v) is int and 0<=v<=9007199254740991
def uid(v):
    try:return isinstance(v,str) and str(uuid.UUID(v))==v
    except (ValueError,AttributeError):return False
def raw(v):return json.dumps(v,ensure_ascii=False,separators=(",",":"),allow_nan=False)

def prepare_initial_link(*,claims,consent,source_json,review_native,clock=time.time):
    """Return an exact command and short-lived, server-only review callback.

    Full source is strict JSON, with all metadata included in the digest.
    The injected reviewer must actually validate the native semantics; its
    returned projection is independently checked against the exact source.
    """
    need(callable(review_native) and callable(clock))
    start=clock()
    need(fields(claims,CLAIMS) and uid(claims["sub"]) and uid(claims["session_id"]))
    need(claims["iss"]=="https://plymigufepnnlzgybpuh.supabase.co/auth/v1" and claims["aud"]==claims["role"]=="authenticated" and claims["is_anonymous"] is False)
    need(uint(claims["iat"]) and uint(claims["exp"]) and claims["iat"]<=start<claims["exp"] and start-claims["iat"]<=300 and 0<claims["exp"]-claims["iat"]<=3600)
    need(fields(consent,CONSENT) and consent["subject"]==claims["sub"] and consent["session"]==claims["session_id"] and uid(consent["account"]) and uid(consent["request"]) and consent["explicit"] is True)
    need(all(uint(consent[k]) for k in ("identityRevision","consentRevision","epoch","sourceRevision")) and min(consent["identityRevision"],consent["epoch"],consent["sourceRevision"])>=1)
    need(isinstance(source_json,str) and len(source_json.encode("utf-8"))<=8000000)
    source=strict(source_json)
    need(fields(source,("schema","revision","quarantined","rows")) and type(source["schema"]) is int and source["schema"]==1 and source["revision"]==consent["sourceRevision"] and uint(source["revision"]) and source["quarantined"] is False)
    rows=source["rows"];need(isinstance(rows,list) and 1<=len(rows)<=10000)
    seen=set();native=[];baseline=0;receipts=0;revisions=set()
    for pair in rows:
        need(isinstance(pair,list) and len(pair)==2 and all(isinstance(x,str) for x in pair))
        k,v=pair;need(k not in seen);seen.add(k)
        value=strict(v)  # also reject duplicate keys in nested raw row JSON
        if k in KEYS:native.append(pair)
        elif k=="bfit-fixture-cutover-baseline-v1":
            need(fields(value,("version","sha256")) and type(value["version"]) is int and value["version"]==1 and value["sha256"]==sha("[]"));baseline+=1
        elif k.startswith("bfit-fixture-receipt:"):
            ident=k[len("bfit-fixture-receipt:"):]
            need(uid(ident) and fields(value,("id","action","revision")) and value["id"]==ident and isinstance(value["action"],str) and len(value["action"].encode("utf-16-le"))//2<=32000 and uint(value["revision"]) and 1<=value["revision"]<=source["revision"] and value["revision"] not in revisions)
            revisions.add(value["revision"]);receipts+=1
        else:raise ReviewHold("unsupported source record")
    need(baseline==1 and native)
    next_raw=canonical(sorted(native))
    source_raw=raw({"schema":1,"revision":source["revision"],"quarantined":False,"rows":sorted(rows)})
    sd,nd=sha(source_raw),sha(next_raw)
    need(digest(consent["sourceDigest"]) and digest(consent["nextDigest"]) and consent["sourceDigest"]==sd and consent["nextDigest"]==nd)
    proof=review_native(claims["sub"],source_raw)
    need(fields(proof,PROOF) and proof=={"status":"source-subset-reviewed","subject":claims["sub"],"sourceRevision":source["revision"],"sourceDigest":sd,"nextRaw":next_raw,"nextDigest":nd,"recordCount":len(native),"retainedLocal":{"baseline":baseline,"receipts":receipts},"uploadAuthorized":False,"restoreAuthorized":False,"releaseAdmission":False})
    need(all(proof[k] is False for k in ("uploadAuthorized","restoreAuthorized","releaseAdmission")))
    p={"operation":"initial-link","account":consent["account"],"request":consent["request"],"identityRevision":consent["identityRevision"],"consentRevision":consent["consentRevision"],"epoch":consent["epoch"],"explicit":True,"sourceDigest":sd,"nextRaw":next_raw,"nextDigest":nd}
    bound=raw({"subject":claims["sub"],"session":claims["session_id"],"review":p})
    deadline=min(start+60,claims["iat"]+300,claims["exp"])
    need(start<=clock()<deadline)
    def exact_review(evidence):
        try:return isinstance(evidence,str) and evidence==bound and start<=clock()<deadline
        except Exception:return False
    return {"claims":dict(claims),"review":p},exact_review
