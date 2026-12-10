"""Review-only synthetic mixed history recovery. Not a hosted endpoint or account export."""
import json
from copy import deepcopy
from .advanced_shared_history_fixture import validate,reconstruct
from .nine_family_server_preflight import exact,integer,hex_digest,raw_digest
MAX_EVENTS=400
MAX_BYTES=4*1024*1024
def bounded(v):
    if len(json.dumps(v,ensure_ascii=False,separators=(",",":"),allow_nan=False).encode("utf-8"))>MAX_BYTES:raise ValueError("recovery bound")
def recover(anchor,events,*,trusted_head,trusted_chain):
    a=validate(anchor)
    if not isinstance(events,list) or len(events)>MAX_EVENTS or not exact(trusted_chain,("anchorDigest","eventDigests")) or trusted_chain["anchorDigest"]!=raw_digest(a) or not isinstance(trusted_chain["eventDigests"],list) or len(events)!=len(trusted_chain["eventDigests"]):raise ValueError("chain boundary")
    bounded([a,events])
    for e,d in zip(events,trusted_chain["eventDigests"]):
        if not hex_digest(d):raise ValueError("event digest")
        a=reconstruct(a,e,expected_event_digest=d)
    if trusted_head!={"scope":a["scope"],"generation":a["generation"],"revision":a["revision"],"digest":raw_digest(a)}:raise ValueError("head mismatch")
    return a
def review_copy(anchor,events,*,trusted_head,trusted_chain,trusted_account,purpose,fictional=False):
    if fictional is not True or purpose not in ("training-export","restore-review"):raise ValueError("review only")
    scope=trusted_head["scope"]
    if not exact(trusted_account,("scope","generation","identityRevision","sessionActive","verified","lifecycle","syncEnabled")) or trusted_account["scope"]!=scope or not integer(trusted_account["generation"]) or trusted_account["generation"]!=trusted_head["generation"] or not integer(trusted_account["identityRevision"]) or trusted_account["sessionActive"] is not True or trusted_account["verified"] is not True or trusted_account["lifecycle"]!="active" or type(trusted_account["syncEnabled"]) is not bool:raise ValueError("account boundary")
    a=recover(anchor,events,trusted_head=trusted_head,trusted_chain=trusted_chain)
    result=dict(format=1,purpose=purpose,scope=scope,generation=a["generation"],revision=a["revision"],digest=raw_digest(a),writeAuthorized=False,restoreAuthorized=False,releaseAdmission=False)
    if purpose=="training-export":
        # Export remains available when sync is disabled; training-only, not a full account export.
        result["anchor"]=deepcopy(anchor)
        result["events"]=deepcopy(events)
        bounded(result)
    else:
        # Preview is metadata only; no application to a device.
        result["nativeRecords"]=len(a["native"])
        result["advancedCommands"]=len(a["advanced"])
    return result
