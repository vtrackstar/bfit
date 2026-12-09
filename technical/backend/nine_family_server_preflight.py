"""Server-side diagnostic consent preflight, deliberately NOT an upload endpoint.
Inputs named trusted must be obtained within a server-controlled transaction, not
from request JSON. No database access, real identity, network, or write permission.
Keep the existing four-family durable store unchanged until all-nine qualification.
"""
import hashlib,json,re
KEYS=frozenset(("bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1","bfit-glutes-v1","bfit-mobility-draft-v1","bfit.conditioning.public.v1","bfit-50plus-v1","bfit-weekend-warrior-v1"))
LIMIT=8_000_000
MAX_INT=2**53-1
def exact(v,fields):return isinstance(v,dict) and set(v)==set(fields)
def integer(v):return type(v) is int and 0<=v<=MAX_INT
def ident(v):return isinstance(v,str) and re.fullmatch(r"fixture-[a-z0-9-]{1,80}",v) is not None
def hex_digest(v):return isinstance(v,str) and re.fullmatch("[0-9a-f]{64}",v) is not None
def raw_digest(v):return hashlib.sha256(json.dumps(v,ensure_ascii=False,separators=(",",":"),allow_nan=False).encode("utf-8")).hexdigest()
def rows(v):
    if not isinstance(v,list) or len(v)>len(KEYS):raise ValueError("record count")
    seen=set();size=0
    for p in v:
        if not isinstance(p,list) or len(p)!=2 or not isinstance(p[0],str) or p[0] not in KEYS or p[0] in seen or not isinstance(p[1],str) or len(p[1])>LIMIT:raise ValueError("unmapped row")
        seen.add(p[0]);size+=len(p[0].encode("utf-8"))+len(p[1].encode("utf-8"))
        if size>LIMIT:raise ValueError("record bytes")
        # Raw strings are the evidence. Parse only to check basic shape, never canonicalize their contents.
        q=json.loads(p[1],parse_constant=lambda x:(_ for _ in ()).throw(ValueError("invalid JSON")))
        if not isinstance(q,dict) and not (p[0]=="bfit-mobility-draft-v1" and isinstance(q,list)):raise ValueError("record shape")
    return sorted(v,key=lambda p:p[0])
def snapshot_digest(s,subject):
    if not ident(subject) or not exact(s,("subject","revision","quarantined","rows")) or s["subject"]!=subject or not integer(s["revision"]) or s["quarantined"] is not False:raise ValueError("snapshot boundary")
    return raw_digest(dict(subject=subject,revision=s["revision"],quarantined=False,rows=rows(s["rows"])))
def candidate_digest(subject,v):
    if not ident(subject):raise ValueError("subject")
    return raw_digest(dict(subject=subject,rows=rows(v)))
BINDING=("subject","tenant","epoch","intent","scope","baseRevision","localRevision","remoteRevision","baseDigest","localDigest","remoteDigest","candidateDigest","recordCount")
def preflight(binding,*,trusted_identity, trusted_receipt, trusted_control, trusted_review, base,local,remote,candidate,fictional=False):
    deny={"status":"review-required","uploadAuthorized":False,"applyAuthorized":False,"trainingAuthorized":False,"releaseAdmission":False}
    try:
        if fictional is not True or not exact(binding,BINDING):return deny
        b=binding;s=b["subject"]
        if not all(ident(b[k]) for k in ("subject","tenant","intent")) or b["scope"]!="self-training-records" or not all(integer(b[k]) for k in ("epoch","baseRevision","localRevision","remoteRevision","recordCount")) or not all(hex_digest(b[k]) for k in ("baseDigest","localDigest","remoteDigest","candidateDigest")):return deny
        if trusted_identity!={"subject":s,"tenant":b["tenant"],"epoch":b["epoch"],"verified":True,"fresh":True,"sessionActive":True}:return deny
        if trusted_control!={"state":"not-paused","revision":trusted_receipt.get("controlRevision")} or not integer(trusted_control["revision"]):return deny
        expected={"subject":s,"tenant":b["tenant"],"intent":b["intent"],"state":"open","epoch":b["epoch"],"controlRevision":trusted_control["revision"],"baseRevision":b["baseRevision"],"localRevision":b["localRevision"],"remoteRevision":b["remoteRevision"],"baseDigest":b["baseDigest"],"localDigest":b["localDigest"],"remoteDigest":b["remoteDigest"],"candidateDigest":b["candidateDigest"]}
        if trusted_receipt!=expected:return deny
        for name,v in (("base",base),("local",local),("remote",remote)):
            if v["revision"]!=b[name+"Revision"] or snapshot_digest(v,s)!=b[name+"Digest"]:return deny
        if min(local["revision"],remote["revision"])<base["revision"] or (local["revision"]==base["revision"] and b["localDigest"]!=b["baseDigest"]) or (remote["revision"]==base["revision"] and b["remoteDigest"]!=b["baseDigest"]):return deny
        proposed=rows(candidate)
        if len(proposed)!=b["recordCount"] or candidate_digest(s,proposed)!=b["candidateDigest"]:return deny
        # Preserve every observed key; no deletion or unknown row admitted by a digest.
        # Native server proof must independently establish actual history retention.
        if not {p[0] for v in (base,local,remote) for p in v["rows"]}<={p[0] for p in proposed}:return deny
        if trusted_review!={"binding":b,"nativeValid":True,"observedHistoryPreserved":True,"safetyClear":True,"attemptAbsent":True}:return deny
        return {**deny,"status":"transaction-preflight-reviewed"}
    except (ValueError,TypeError,KeyError,AttributeError,OverflowError):return deny
