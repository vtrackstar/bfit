"""CI-only native replay-to-ticket bridge; no hosted endpoint or live signing key.
The caller is a trusted isolated server harness, not a browser/API request.
The independent reviewer runs in a separate process against sealed source.
"""
import copy,json,os,subprocess
from pathlib import Path
from .contracts import Hold,require
from .increment_nine_durable import ALL_SCOPES,FIELDS,continuity
from .nine_family_server_preflight import exact,integer,ident,hex_digest,rows,snapshot_digest,candidate_digest,raw_digest
from .hosted_increment_admission_ticket import issue

SEAL="b2a083d0b52b1794d534d1e40021d163b26bf464d6e8736e0f13c435d20fa564"
CONTEXT=("subject","session","account","intent","expectedRevision","identityRevision","consentRevision","epoch","enabled","active")
ROOT=Path(__file__).resolve().parents[2]

def issue_reviewed_fixture(key,*,context,base,packet,fixture_now,clock,running_observation=None):
    require(os.environ.get("CI")=="true" and os.environ.get("BFIT_SERVER_NATIVE_REVIEW")=="1","isolated native review required")
    require(callable(clock) and integer(fixture_now),"fixture clock required")
    c,b,p=copy.deepcopy((context,base,packet))
    require(exact(c,CONTEXT) and all(ident(c[k]) for k in ("subject","session","account","intent")) and c["enabled"] is True and c["active"] is True,"trusted fictional context required")
    require(all(integer(c[k]) for k in ("expectedRevision","identityRevision","consentRevision","epoch")) and c["identityRevision"]>=1 and c["epoch"]>=1,"trusted revision context required")
    require(isinstance(p,dict) and "independentReview" not in p and exact(p.get("binding"),FIELDS),"native packet boundary")
    binding=p["binding"];subject=c["subject"];rev=c["expectedRevision"]
    require(binding["subject"]==subject and type(rev) is int and 1<=rev<16 and binding["baseRevision"]==binding["remoteRevision"]==rev,"exact base context required")
    require(exact(b,("subject","revision","quarantined","rows")) and b["subject"]==subject and b["revision"]==rev and b["quarantined"] is False,"trusted snapshot required")
    old,new=rows(b["rows"]),rows(p.get("rows"))
    require(old==b["rows"] and new==p["rows"] and len(old)==len(new)==9 and binding["recordCount"]==9,"canonical nine rows required")
    changed=[k for k,v in new if dict(old).get(k)!=v]
    require(len(changed)==1 and ALL_SCOPES.get(changed[0])==binding["scope"],"one qualified family required")
    require(continuity(old,new,scope=binding["scope"])==binding["scope"],"native continuity required")
    require(snapshot_digest(b,subject)==binding["baseDigest"] and candidate_digest(subject,new)==binding["candidateDigest"] and snapshot_digest(dict(subject=subject,revision=rev+1,quarantined=False,rows=new),subject)==binding["localDigest"],"native digest mismatch")
    s=p.get("snapshot")
    require(exact(s,("schema","revision","quarantined","rows")) and s["schema"]==1 and s["quarantined"] is False and integer(s["revision"]) and s["revision"]==binding["sourceRevision"] and isinstance(s["rows"],list) and all(isinstance(x,list) and len(x)==2 and all(isinstance(v,str) for v in x) for x in s["rows"]),"source shape mismatch")
    canonical_source=dict(schema=1,revision=s["revision"],quarantined=False,rows=sorted(s["rows"],key=lambda x:x[0]))
    require(raw_digest(canonical_source)==binding["sourceDigest"],"source digest mismatch")
    require(all(hex_digest(binding[k]) for k in ("sourceDigest","activationDigest")),"source evidence")
    request=dict(base=b,packet=p,fixtureNow=fixture_now)
    if running_observation is not None:request["runningObservation"]=copy.deepcopy(running_observation)
    raw=json.dumps(request,ensure_ascii=False,separators=(",",":"),allow_nan=False).encode("utf-8")
    require(len(raw)<=8_000_000,"bounded native evidence")
    try:
        proc=subprocess.run(["node",str(ROOT/"technical/provider-sandbox/hosted-native-increment-review.mjs")],cwd=ROOT,input=raw,capture_output=True,timeout=45,check=True)
        require(len(proc.stdout)<=4096,"bounded review result")
        proof=json.loads(proc.stdout)
    except (OSError,ValueError,subprocess.SubprocessError):
        raise Hold("independent native review unavailable") from None
    expected=dict(status="server-increment-reviewed",baseDigest=binding["baseDigest"],candidateDigest=binding["candidateDigest"],sourceDigest=binding["sourceDigest"],scope=binding["scope"],key=changed[0],releaseAdmission=False)
    require(proof==expected,"independent native review mismatch")
    now=clock();require(integer(now) and now<=2**53-1-120000,"admission clock")
    # The native proof uses subject/snapshot digests; the writer binds the
    # exact raw rows. Independently compute both; do not substitute one for the other.
    envelope=dict(subject=subject,session=c["session"],account=c["account"],intent=c["intent"],expectedRevision=rev,
        baseDigest=raw_digest(old),candidateDigest=raw_digest(new),scope=binding["scope"],
        identityRevision=c["identityRevision"],consentRevision=c["consentRevision"],epoch=c["epoch"],validatorSeal=SEAL,issuedAt=now,expiresAt=now+120000)
    return issue(key,envelope,now,review=lambda e:e==envelope)
