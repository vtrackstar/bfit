"""Synthetic read-only previous performance seam. No recommendation or write authorization."""
from .advanced_shared_recovery_fixture import recover
from .nine_family_server_preflight import exact,integer,ident
def previous(anchor,events,*,trusted_head,trusted_chain,trusted_account,replay,protocol,basis,kind,before_date,fictional=False):
    from datetime import date
    if fictional is not True or not callable(replay) or not all(isinstance(x,str) and 0<len(x)<=160 for x in (protocol,basis,kind,before_date)):raise ValueError("query")
    if date.fromisoformat(before_date).isoformat()!=before_date:raise ValueError("date")
    s=trusted_head["scope"]
    if not exact(trusted_account,("scope","generation","identityRevision","verified","sessionActive","lifecycle")) or trusted_account["scope"]!=s or not integer(trusted_account["generation"]) or trusted_account["generation"]!=trusted_head["generation"] or not integer(trusted_account["identityRevision"]) or trusted_account["verified"] is not True or trusted_account["sessionActive"] is not True or trusted_account["lifecycle"]!="active":raise ValueError("account")
    a=recover(anchor,events,trusted_head=trusted_head,trusted_chain=trusted_chain)
    r=replay(s,a["advanced"])
    if r.get("status")!="fixture-workspace-report" or r.get("scope")!=s or r.get("version")!=len(a["advanced"]) or r.get("trainingAuthorized") is not False or r["ledger"]["status"]!="fixture-report":raise ValueError("replay")
    sessions={x["id"]:x for x in r["ledger"]["sessions"]}
    attempts=r["ledger"]["attemptHeads"]
    if len({(x["session"],x["line"],x["bout"]) for x in attempts})!=len(attempts) or any(x["session"] not in sessions or x["tenant"]!=s["tenant"] or x["subject"]!=s["subject"] for x in attempts):raise ValueError("attempt scope")
    matches=[x for x in attempts if x["status"]=="completed" and x["protocol"]==protocol and x["basis"]==basis and x["kind"]==kind and sessions[x["session"]]["date"]<before_date]
    latest=max((sessions[x["session"]]["date"] for x in matches),default=None)
    # Return all matching confirmed attempts from latest date, never assume chronological order across same-day sessions.
    selected=[dict(session=x["session"],line=x["line"],bout=x["bout"],metrics=x["metrics"]) for x in matches if sessions[x["session"]]["date"]==latest]
    return dict(status="fixture-previous-performance",date=latest,attempts=selected,comparison="exact-reviewed-protocol-basis-kind",pendingIncluded=False,trainingAuthorized=False,writeAuthorized=False,releaseAdmission=False)
