"""Private CI-only read path for the existing provider head/event/anchor.
No expected scenario events, no network or mutation. Caller must already hold
the account lock and verified server-owned subject/account binding.
Preserves Python v1 byte encoding; do not silently canonicalize old hashes."""
import hashlib,json,os
from copy import deepcopy
from .nine_family_server_preflight import raw_digest,exact,integer,hex_digest,ident,rows
from .advanced_shared_history_fixture import validate,reconstruct
from .history_delta_rehearsal import apply as native_apply
from .history_shadow_rehearsal import fingerprint as legacy_fingerprint
from .training_sync_snapshot import digest
from .test_provider_sandbox_schema import A,B,X,Y
SCHEMA="bfit_training_candidate"
BOUND=4*1024*1024
def encode(v):return json.dumps(v,ensure_ascii=False,separators=(",",":"),allow_nan=False)
def sha(s):return hashlib.sha256(s.encode("utf-8")).hexdigest()
def unique(pairs):
    v={}
    for k,x in pairs:
        if k in v:raise ValueError("duplicate JSON key")
        v[k]=x
    return v
def decode(raw):
    if not isinstance(raw,str) or len(raw.encode("utf-8"))>BOUND:raise ValueError("byte budget")
    return json.loads(raw,object_pairs_hook=unique,parse_constant=lambda _:(_ for _ in ()).throw(ValueError("nonfinite")))
def unwrap(body,fp):
    if not exact(body,("format","raw")) or body["format"]!="mixed-history-v1" or not hex_digest(fp):raise ValueError("wrapper")
    raw=body["raw"];v=decode(raw)
    if sha(raw)!=fp or encode(v)!=raw:raise ValueError("storage bytes")
    return v
def intent(e):return "fixture-mixed-"+e["domain"]+":"+(e["command"]["id"] if e["domain"]=="advanced-command" else e["intent"])
def seal(batch,es):
    if not isinstance(batch,str) or not batch.startswith("fixture-provider-") or len(batch)>100 or not 1<=len(es)<=100:raise ValueError("batch boundary")
    return dict(batchId=batch,firstRevision=es[0]["revision"],finalRevision=es[-1]["revision"],eventDigests=[raw_digest(e) for e in es],baseDigest=es[0]["baseDigest"])
def load(db,*,account,subject,scope,fictional=False):
    if fictional is not True or os.environ.get("CI")!="true" or os.environ.get("BFIT_ADVANCED_PG17")!="1" or db.info.dbname!="bfit_synthetic" or db.info.host not in ("127.0.0.1","::1") or (account,subject) not in ((X,A),(Y,B)):raise ValueError("isolated only")
    def context():
        role,s,a=db.execute("SELECT current_user,current_setting('bfit.training_subject',true),current_setting('bfit.training_account',true)").fetchone()
        if role not in ("bfit_training_reader","bfit_training_writer") or (s,a)!=(subject,account):raise ValueError("bound role")
        i=db.execute("SELECT auth_subject::text,lifecycle,revision FROM bfit_account.identity WHERE account_id=%s",(account,)).fetchone()
        c=db.execute("SELECT enabled,revision,epoch FROM "+SCHEMA+".consent WHERE account_id=%s",(account,)).fetchone()
        if not i or i[0]!=subject or i[1] not in ("active","paused") or not c:raise ValueError("identity")
        return i,c
    with db.transaction():
        db.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,58241029))",(account,))
        before=context()
        h=db.execute("SELECT revision,generation,digest FROM "+SCHEMA+".head WHERE account_id=%s",(account,)).fetchone()
        if not h or not integer(h[0]) or not 1<=h[0]<=401 or not integer(h[1]) or not hex_digest(h[2]):raise ValueError("head")
        # Check aggregate bytes before fetching payloads; cap all chain rows.
        n,size=db.execute("SELECT count(*),coalesce(sum(octet_length(body::text)),0) FROM "+SCHEMA+".event WHERE account_id=%s",(account,)).fetchone()
        if n!=h[0]-1 or size>BOUND:raise ValueError("event inventory")
        an,ab=db.execute("SELECT count(*),coalesce(sum(octet_length(body::text)),0) FROM "+SCHEMA+".anchor WHERE account_id=%s",(account,)).fetchone()
        if not 1<=an<=26 or ab+size>BOUND:raise ValueError("anchor inventory")
        anchors={r:(d,v) for r,d,v in db.execute("SELECT revision,digest,body FROM "+SCHEMA+".anchor WHERE account_id=%s ORDER BY revision",(account,))}
        if 1 not in anchors:raise ValueError("initial anchor")
        d,a=anchors[1]
        if not exact(a,("revision","digest","rows")) or a["revision"]!=1 or rows(a["rows"])!=a["rows"] or digest(a["rows"])!=d or a["digest"]!=d:raise ValueError("initial anchor")
        prior=a["rows"];legacy_digest=d;visited={1};current=None;pending=[];receipts={};intents=set()
        for expected,(r,i,bd,nd,fp,body) in enumerate(db.execute("SELECT revision,intent,base_digest,next_digest,fingerprint,body FROM "+SCHEMA+".event WHERE account_id=%s ORDER BY revision",(account,)),2):
            if r!=expected or not isinstance(i,str) or not i or i in intents or not all(hex_digest(x) for x in (bd,nd,fp)):raise ValueError("event columns")
            intents.add(i)
            if current is None and body.get("format")!="mixed-history-v1":
                if legacy_fingerprint(body)!=fp or body.get("baseDigest")!=bd or body.get("nextDigest")!=nd or bd!=legacy_digest:raise ValueError("legacy chain")
                prior=native_apply(prior,body,r);legacy_digest=digest(prior)
                if nd!=legacy_digest:raise ValueError("legacy digest")
                if (r-1)%16==0:
                    if anchors.get(r)!=(nd,dict(revision=r,digest=nd,rows=prior)):raise ValueError("legacy checkpoint")
                    visited.add(r)
                continue
            v=unwrap(body,fp)
            if current is None:
                if not exact(v,("domain","revision","baseDigest","nextDigest","state")) or v["domain"]!="mixed-format-transition" or i!="fixture-format-transition" or v["revision"]!=r or v["baseDigest"]!=bd or bd!=legacy_digest:raise ValueError("transition")
                current=validate(v["state"])
                if current["scope"]!=scope or current["generation"]!=h[1] or current["revision"]!=r or current["native"]!=prior or current["advanced"] or v["nextDigest"]!=nd or raw_digest(current)!=nd:raise ValueError("transition state")
                continue
            if not exact(v,("event","receipt")):raise ValueError("event envelope")
            e=v["event"]
            if (r,i,bd,nd)!=(e["revision"],intent(e),e["baseDigest"],e["nextDigest"]):raise ValueError("mixed columns")
            current=reconstruct(current,e,expected_event_digest=raw_digest(e));pending.append(e)
            if len(pending)>100:raise ValueError("batch limit")
            receipt=v["receipt"]
            if receipt is not None:
                if not isinstance(receipt,dict) or receipt.get("batchId") in receipts or receipt!=seal(receipt.get("batchId"),pending):raise ValueError("receipt")
                receipts[receipt["batchId"]]=receipt;pending=[]
        if current is None or pending or not receipts or set(anchors)!=visited or (current["revision"],current["generation"],raw_digest(current))!=h:raise ValueError("mixed head or incomplete chain")
        if context()!=before or db.execute("SELECT revision,generation,digest FROM "+SCHEMA+".head WHERE account_id=%s",(account,)).fetchone()!=h:raise ValueError("head or authority changed")
        return dict(account=account,subject=subject,generation=h[1],revision=h[0],digest=h[2],stateRaw=encode(current)),receipts

def candidate_bytes(state_raw,commands_raw):
    """Internal byte preparation only, no semantic validation or authority.
    Parse commands once from the exact JS wire text. Existing history retains
    its original number representation and insertion order in Python."""
    state=validate(decode(state_raw));commands=decode(commands_raw)
    if encode(state)!=state_raw:raise ValueError("noncanonical source bytes")
    if not isinstance(commands,list) or not 1<=len(commands)<=100 or len(commands_raw.encode())>1048576:raise ValueError("command budget")
    candidate=validate(dict(state,revision=state["revision"]+len(commands),advanced=state["advanced"]+deepcopy(commands)))
    raw=encode(candidate)
    if len(raw.encode())>BOUND:raise ValueError("state budget")
    return dict(stateRaw=raw,digest=sha(raw),commandDigest=sha(commands_raw))
