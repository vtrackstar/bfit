"""Private reviewed increment preparation; no route or deployment.

The history and transition adapters are trusted server dependencies. A digest
or a valid final snapshot alone cannot establish a legitimate workout change.
The SQL writer independently fences account/session/consent/current head.
"""
import time
from .customer_initial_link_review import prepare_initial_link,CONSENT,fields,need,raw,uint
from .customer_native_replay_review import canonical,strict,sha,MAX_EVENTS

EXTRA={"baseRevision","baseDigest","operation"}
HISTORY={"status","revision","digest","rows","semanticVerified","restoreAuthorized","releaseAdmission"}

def prepare_increment(*,claims,consent,source_json,read_history,review_native,review_transition,clock=time.time):
    need(callable(read_history) and callable(review_transition) and callable(clock))
    start=clock()
    need(fields(consent,CONSENT|EXTRA) and consent["operation"] in ("increment","add-family"))
    need(uint(consent["baseRevision"]) and 1<=consent["baseRevision"]<MAX_EVENTS+1)
    # Full local source and native review must pass before a transition is considered.
    initial,source_check=prepare_initial_link(claims=claims,consent={k:consent[k] for k in CONSENT},source_json=source_json,review_native=review_native,clock=clock)
    p=initial["review"]
    history=read_history({"claims":dict(claims),"account":p["account"]})
    need(fields(history,HISTORY) and history["status"]=="history-integrity-verified" and history["revision"]==consent["baseRevision"] and history["digest"]==consent["baseDigest"])
    need(all(history[k] is False for k in ("semanticVerified","restoreAuthorized","releaseAdmission")))
    prior=canonical(history["rows"]);need(sha(prior)==consent["baseDigest"])
    old,new=dict(strict(prior)),dict(strict(p["nextRaw"]))
    if consent["operation"]=="add-family":
        need(set(old)<set(new) and len(new)==len(old)+1 and all(new[k]==v for k,v in old.items()))
        key=next(iter(set(new)-set(old)))
    else:
        need(set(old)==set(new))
        changes=[k for k in old if old[k]!=new[k]]
        need(len(changes)==1);key=changes[0]
    initial_evidence=raw({"subject":claims["sub"],"session":claims["session_id"],"review":p})
    # Trusted native adapter must independently review prior, next, exact
    # source, and the specific native initialization or transition semantics.
    # No generic observed-continuity diagnostic is sufficient on its own.
    transition={"subject":claims["sub"],"session":claims["session_id"],"account":p["account"],"operation":consent["operation"],"key":key,"baseRevision":consent["baseRevision"],"baseDigest":consent["baseDigest"],"priorRaw":prior,"nextRaw":p["nextRaw"],"nextDigest":p["nextDigest"],"sourceDigest":p["sourceDigest"]}
    need(review_transition(raw(transition),source_json) is True)
    need(source_check(initial_evidence))
    next_payload=dict(p,operation=consent["operation"],baseRevision=consent["baseRevision"],baseDigest=consent["baseDigest"],priorRaw=prior)
    bound=raw({"subject":claims["sub"],"session":claims["session_id"],"review":next_payload})
    deadline=min(start+60,claims["iat"]+300,claims["exp"])
    need(start<=clock()<deadline)
    def exact_review(evidence):
        try:return isinstance(evidence,str) and evidence==bound and start<=clock()<deadline and source_check(initial_evidence)
        except Exception:return False
    return {"claims":dict(claims),"review":next_payload},exact_review
