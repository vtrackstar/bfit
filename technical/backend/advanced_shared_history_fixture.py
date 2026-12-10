"""Pure synthetic history envelope; no DB, hosted credentials or second writer.
Native rows retain their existing validator/codec. An advanced event is a distinct
typed domain, not a fabricated tenth native row. This is not a production format.
"""
from copy import deepcopy
from .advanced_shared_admission_fixture import review, PIN
from .nine_family_server_preflight import exact, integer, ident, rows, raw_digest
FIELDS=("format","scope","generation","revision","native","advanced")
def validate(state):
    if not exact(state,FIELDS) or state["format"]!=1 or type(state["format"]) is not int:raise ValueError("format")
    s=state["scope"]
    if not exact(s,("tenant","subject","epoch")) or not all(ident(s[k]) for k in ("tenant","subject")) or type(s["epoch"]) is not int or s["epoch"]!=1:raise ValueError("scope")
    if not integer(state["generation"]) or not integer(state["revision"]):raise ValueError("revision")
    h=state["advanced"]
    if not isinstance(h,list) or len(h)>1000 or state["revision"]<len(h):raise ValueError("history")
    if any(not isinstance(c,dict) or not ident(c.get("id")) or type(c.get("expectedVersion")) is not int or c["expectedVersion"]!=i or type(c.get("epoch")) is not int or c["epoch"]!=s["epoch"] for i,c in enumerate(h)):raise ValueError("command")
    if len({c["id"] for c in h})!=len(h) or rows(state["native"])!=state["native"]:raise ValueError("duplicate or noncanonical rows")
    return deepcopy(state)
def make_event(state,binding,*,candidate,trusted_scope,trusted_control,trusted_replay,trusted_head,command,fictional=False):
    a=validate(state)
    if fictional is not True or a["revision"]>=2**53-1 or len(a["advanced"])>=1000:raise ValueError("held")
    if trusted_head!={"scope":a["scope"],"generation":a["generation"],"revision":a["revision"],"digest":raw_digest(a)}:raise ValueError("stale shared head")
    if any(binding.get(k)!=v for k,v in a["scope"].items()):raise ValueError("scope")
    checked=review(binding,trusted_scope=trusted_scope,trusted_control=trusted_control,trusted_replay=trusted_replay,native_before=a["native"],native_after=a["native"],history=a["advanced"],command=command,candidate=candidate,fictional=True)
    if checked["status"]!="fixture-integration-reviewed":raise ValueError("review")
    b={**a,"revision":a["revision"]+1,"advanced":a["advanced"]+[deepcopy(command)]}
    validate(b)
    return dict(format=1,domain="advanced-command",build=PIN,scope=a["scope"],generation=a["generation"],revision=b["revision"],baseDigest=raw_digest(a),nextDigest=raw_digest(b),command=deepcopy(command))
def apply_event(state,event,*,expected_event_digest):
    """Reconstruct only from independently trusted event digest, never grant admission."""
    a=validate(state)
    if not exact(event,("format","domain","build","scope","generation","revision","baseDigest","nextDigest","command")) or type(event["format"]) is not int or event["format"]!=1 or event["domain"]!="advanced-command" or event["build"]!=PIN or event["scope"]!=a["scope"] or not integer(event["generation"]) or event["generation"]!=a["generation"] or not integer(event["revision"]) or event["revision"]!=a["revision"]+1 or event["baseDigest"]!=raw_digest(a) or raw_digest(event)!=expected_event_digest:raise ValueError("event boundary")
    b=validate({**a,"revision":event["revision"],"advanced":a["advanced"]+[deepcopy(event["command"])]})
    if raw_digest(b)!=event["nextDigest"]:raise ValueError("reconstruction")
    return b
