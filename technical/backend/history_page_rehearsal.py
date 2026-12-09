"""Local fixture keyset history review prototype; not an account export or API.
Pages validate exact payloads and adjacent receipt continuity, without returning
raw training records. Only a completed traversal reviews the full pinned chain.
The existing write ceiling, schema, authority, and tenant lock are unchanged.
"""
import hashlib,hmac,json
from .store import connect
from .private_http import ident
from .training_sync_control import require_not_fenced
from .training_sync_snapshot import materialize
from .initial_nine_link_durable import PREFIX,validate_nine,require
from .increment_nine_durable import continuity
from .nine_family_server_preflight import exact,integer,hex_digest,snapshot_digest

PAGE_MAX=3
TTL_MS=120000
def page_history(tenant,owner,*,session_guard,clock,secret,cursor=None,limit=PAGE_MAX,fictional=False):
    require(fictional is True and ident(tenant) and ident(owner) and callable(session_guard) and callable(clock) and isinstance(secret,bytes) and len(secret)>=32 and integer(limit) and 1<=limit<=PAGE_MAX,"fictional bounded page required")
    now=clock();require(integer(now),"invalid clock")
    def sign(body):
        return hmac.new(secret,json.dumps(body,sort_keys=True,separators=(",",":")).encode(),hashlib.sha256).hexdigest()
    def guard(db):
        a=session_guard(db)
        require(exact(a,("subject","tenant","epoch","verified","fresh","sessionActive")) and a["subject"]==owner and a["tenant"]==tenant and integer(a["epoch"]) and all(a[k] is True for k in ("verified","fresh","sessionActive")),"owner session required")
        require_not_fenced(db,tenant,owner)
        return a.copy()
    def manifest(db,rev):
        return db.execute("SELECT revision,intent,digest FROM bfit_synthetic.app_training_sync_manifest WHERE tenant=%s AND owner_id=%s AND revision=%s",(tenant,owner,rev)).fetchone()
    def verify(db,m):
        require(m and m["intent"].startswith(PREFIX) and hex_digest(m["digest"]),"unrecognized history")
        r=db.execute("SELECT state,base_digest,local_digest,remote_digest FROM bfit_synthetic.app_training_sync_receipt WHERE tenant=%s AND owner_id=%s AND intent=%s",(tenant,owner,m["intent"])).fetchone()
        require(r and r["state"]=="committed" and all(hex_digest(r[k]) for k in ("base_digest","local_digest","remote_digest")),"receipt unavailable")
        p=materialize(db,tenant,owner,m,validator=validate_nine)["payload"]
        d=snapshot_digest(dict(subject=owner,revision=m["revision"],quarantined=False,rows=p),owner)
        require(m["revision"]==1 or r["local_digest"]==d,"receipt digest mismatch")
        return p,d,r
    with connect() as db,db.transaction():
        db.execute("SET LOCAL lock_timeout = '5s'")
        db.execute("SET LOCAL statement_timeout = '10s'")
        db.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,58241009))",(tenant,))
        a=guard(db)
        require(not db.execute("SELECT 1 FROM bfit_synthetic.app_training_sync_snapshot WHERE tenant=%s AND owner_id=%s LIMIT 1",(tenant,owner)).fetchone(),"legacy history requires review")
        if cursor is None:
            last=db.execute("SELECT revision,digest FROM bfit_synthetic.app_training_sync_manifest WHERE tenant=%s AND owner_id=%s ORDER BY revision DESC LIMIT 1",(tenant,owner)).fetchone()
            if not last:
                require(guard(db)==a,"session changed")
                return dict(entries=[],nextCursor=None,highWater=0,fullTraversalComplete=True,releaseAdmission=False)
            body=dict(scope="fictional-history-page-v1",tenant=tenant,owner=owner,epoch=a["epoch"],highWater=last["revision"],highDigest=last["digest"],after=0,afterDigest=None,issued=now,expires=now+TTL_MS)
        else:
            require(exact(cursor,("body","mac")) and hex_digest(cursor["mac"]),"invalid cursor")
            body=cursor["body"]
            require(exact(body,("scope","tenant","owner","epoch","highWater","highDigest","after","afterDigest","issued","expires")) and all(integer(body[k]) for k in ("epoch","highWater","after","issued","expires")) and body["scope"]=="fictional-history-page-v1" and body["tenant"]==tenant and body["owner"]==owner and body["epoch"]==a["epoch"] and 1<=body["after"]<body["highWater"] and hex_digest(body["highDigest"]) and hex_digest(body["afterDigest"]) and body["issued"]<=now<=body["expires"] and body["expires"]-body["issued"]==TTL_MS and hmac.compare_digest(cursor["mac"],sign(body)),"invalid or expired cursor")
        high=manifest(db,body["highWater"])
        require(high and high["digest"]==body["highDigest"],"pinned history changed")
        prior=None;previous=snapshot_digest(dict(subject=owner,revision=0,quarantined=False,rows=[]),owner)
        if body["after"]:
            prior,previous,_=verify(db,manifest(db,body["after"]))
            require(previous==body["afterDigest"],"page anchor changed")
        end=min(body["highWater"],body["after"]+limit)
        items=db.execute("SELECT revision,intent,digest FROM bfit_synthetic.app_training_sync_manifest WHERE tenant=%s AND owner_id=%s AND revision>%s AND revision<=%s ORDER BY revision LIMIT %s",(tenant,owner,body["after"],end,limit)).fetchall()
        require([m["revision"] for m in items]==list(range(body["after"]+1,end+1)),"revision gap")
        entries=[];review_bytes=sum(len(k.encode())+len(v.encode()) for k,v in prior) if prior is not None else 0
        for m in items:
            p,d,r=verify(db,m)
            require(r["remote_digest"]==previous,"receipt chain mismatch")
            if prior is not None:continuity(prior,p)
            review_bytes+=sum(len(k.encode())+len(v.encode()) for k,v in p)
            require(review_bytes<=32*1024*1024,"page review budget exceeded")
            entries.append(dict(revision=m["revision"],digest=m["digest"],snapshotDigest=d,recordCount=len(p)))
            prior,previous=p,d
        complete=end==body["highWater"]
        next_body=dict(body,after=end,afterDigest=previous)
        require(guard(db)==a and clock()<=body["expires"],"session or cursor expired")
        return dict(entries=entries,nextCursor=None if complete else dict(body=next_body,mac=sign(next_body)),highWater=body["highWater"],fullTraversalComplete=complete,releaseAdmission=False)
