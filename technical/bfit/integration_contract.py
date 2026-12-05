"""Synthetic preflight for provider event identity and exact revision review. No network."""
from dataclasses import dataclass
from .coach_registry import nonblank

@dataclass(frozen=True)
class Event:
    environment:str
    provider:str
    event_id:str
    payload_digest:str
    verified:bool=False

def replay_review(events):
    seen={};duplicates=0
    for e in events:
        if e.environment!="sandbox" or e.verified is not True or not all(nonblank(v) for v in (e.provider,e.event_id,e.payload_digest)):
            return {"status":"hold_unverified_or_live_event","auto_action":False}
        k=(e.environment,e.provider,e.event_id)
        if k in seen:
            if seen[k]!=e.payload_digest:return {"status":"hold_conflicting_duplicate","auto_action":False}
            duplicates+=1
        else:seen[k]=e.payload_digest
    return dict(status="fictional_replay_review",unique=len(seen),duplicates=duplicates,auto_action=False)

def delivery_review(*,payment_verified=False,intake_accepted=False,safety="unknown",plan_digest=None,review_digest=None,recipient_verified=False,scope_verified=False):
    out=dict(delivery_enabled=False,production_enabled=False)
    if safety!="normal":return out|{"status":"hold_safety"}
    if not all(v is True for v in (payment_verified,intake_accepted,recipient_verified,scope_verified)):
        return out|{"status":"hold_unverified_source"}
    if not nonblank(plan_digest) or plan_digest!=review_digest:return out|{"status":"hold_stale_review"}
    return out|{"status":"fictional_manual_review_only"}
