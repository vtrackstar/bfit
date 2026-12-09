"""Read-only capacity decision policy. Never upgrade, deploy or drop records.
Usage sources are external; missing/unverified samples must never be green.
"""
from datetime import datetime,timezone
from decimal import Decimal,InvalidOperation
METRICS={
 "database_bytes":dict(limit=500_000_000,scope="supabase-project",period="current",max_age_hours=24),
 "cached_egress_bytes":dict(limit=5_000_000_000,scope="supabase-organization",period="billing-cycle",max_age_hours=24),
 "uncached_egress_bytes":dict(limit=5_000_000_000,scope="supabase-organization",period="billing-cycle",max_age_hours=24),
 "monthly_active_users":dict(limit=50_000,scope="supabase-organization",period="billing-cycle",max_age_hours=24),
 "worker_requests":dict(limit=100_000,scope="cloudflare-account",period="utc-day",max_age_hours=1),
 "database_connections":dict(limit=None,scope="supabase-project",period="instant",max_age_hours=1),
}
ACTIONS={
 "normal":"Record baseline and trend; no spending action.",
 "warning":"Investigate drivers and optimize; inspect forecast and peak workload.",
 "action":"Review capacity immediately; limit nonessential cloud workload only after testing; preserve offline use, records and safety.",
 "limit":"Incident review; preserve data and offline access; no automatic upgrade or deletion.",
 "unknown":"Obtain verified, current, correctly scoped measurements; do not infer zero.",
}
def assess(metric, sample, now):
    spec=METRICS[metric]
    def report(state,ratio=None,reason=None):
        return dict(metric=metric,state=state,percent=float(ratio*100) if ratio is not None else None,reason=reason,action=ACTIONS[state],autoUpgrade=False)
    if not isinstance(sample,dict) or sample.get("verified") is not True or sample.get("scope")!=spec["scope"] or sample.get("period")!=spec["period"]:
        return report("unknown",reason="unverified or mismatched scope")
    try:
        observed=sample["observed_at"]
        if not isinstance(observed,datetime) or observed.tzinfo is None or now.tzinfo is None:raise ValueError("timezone required")
        age=(now-observed).total_seconds()
        if age<0 or age>spec["max_age_hours"]*3600:raise ValueError("stale or future sample")
        if spec["period"]=="utc-day" and observed.astimezone(timezone.utc).date()!=now.astimezone(timezone.utc).date():raise ValueError("prior UTC day")
        if spec["period"]=="billing-cycle" and sample.get("current_cycle_confirmed") is not True:raise ValueError("billing cycle not confirmed")
        usage=sample["usage"];limit=sample["limit"]
        if type(usage) is not int or type(limit) is not int or usage<0 or limit<=0:raise ValueError("noninteger or invalid usage")
        if spec["limit"] is not None and limit!=spec["limit"]:raise ValueError("plan limit changed; reverify policy")
        ratio=Decimal(usage)/Decimal(limit)
    except (KeyError,TypeError,ValueError,InvalidOperation,OverflowError) as exc:
        return report("unknown",reason=str(exc))
    state="limit" if ratio>=1 else "action" if ratio>=Decimal("0.85") else "warning" if ratio>=Decimal("0.70") else "normal"
    return report(state,ratio)
