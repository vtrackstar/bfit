"""Exact raw-string delta and bounded replay prototype for local fixture only.
Not a new storage authority, migration, production codec, or write endpoint.
Existing native continuity validation is mandatory for every constructed event.
"""
import json
from .initial_nine_link_durable import require,validate_nine
from .increment_nine_durable import continuity
from .training_sync_snapshot import digest,blob_digest
from .nine_family_server_preflight import exact,integer,hex_digest,LIMIT

INTERVAL=16
def event(prior,next_rows,revision):
    require(integer(revision) and revision>=2,"invalid revision")
    a,b=validate_nine(prior),validate_nine(next_rows)
    scope=continuity(a,b)
    before,after=dict(a),dict(b)
    key=next(k for k in before if before[k]!=after[k]);x,y=before[key],after[key]
    start=0;end=0
    while start<min(len(x),len(y)) and x[start]==y[start]:start+=1
    while end<min(len(x),len(y))-start and x[len(x)-end-1]==y[len(y)-end-1]:end+=1
    e=dict(revision=revision,scope=scope,key=key,baseDigest=digest(a),nextDigest=digest(b),oldBlob=blob_digest(x),newBlob=blob_digest(y),prefix=start,remove=len(x)-start-end,insert=y[start:len(y)-end if end else len(y)])
    require(apply(a,e,revision)==b,"exact delta reconstruction failed")
    return e

def apply(prior,e,revision):
    a=validate_nine(prior)
    require(exact(e,("revision","scope","key","baseDigest","nextDigest","oldBlob","newBlob","prefix","remove","insert")) and integer(revision) and revision>=2 and e["revision"]==revision and integer(e["revision"]) and all(hex_digest(e[k]) for k in ("baseDigest","nextDigest","oldBlob","newBlob")) and integer(e["prefix"]) and integer(e["remove"]) and isinstance(e["insert"],str) and len(e["insert"].encode())<=LIMIT,"invalid delta")
    require(digest(a)==e["baseDigest"],"delta base mismatch")
    rows=dict(a);require(isinstance(e["key"],str) and e["key"] in rows,"delta key mismatch")
    old=rows[e["key"]];p,r=e["prefix"],e["remove"]
    require(0<=p<=len(old) and 0<=r<=len(old)-p and blob_digest(old)==e["oldBlob"],"delta range or blob mismatch")
    new=old[:p]+e["insert"]+old[p+r:]
    require(blob_digest(new)==e["newBlob"],"delta result mismatch")
    rows[e["key"]]=new
    out=validate_nine([[k,v] for k,v in rows.items()])
    require(digest(out)==e["nextDigest"] and continuity(a,out,scope=e["scope"])==e["scope"],"delta continuity mismatch")
    return out

def checkpoint(rows,revision):
    require(integer(revision) and revision>=1,"invalid checkpoint")
    p=validate_nine(rows)
    return dict(revision=revision,digest=digest(p),rows=p)

def replay(anchor,events,target,*,expected_anchor_digest):
    require(exact(anchor,("revision","digest","rows")) and integer(anchor["revision"]) and integer(target) and 0<=target-anchor["revision"]<INTERVAL and isinstance(events,list) and len(events)==target-anchor["revision"] and hex_digest(expected_anchor_digest),"bounded replay required")
    p=validate_nine(anchor["rows"])
    require(digest(p)==anchor["digest"]==expected_anchor_digest,"checkpoint digest mismatch")
    for rev,e in enumerate(events,anchor["revision"]+1):p=apply(p,e,rev)
    return p

def encoded_bytes(value):
    return len(json.dumps(value,ensure_ascii=False,separators=(",",":")).encode())
