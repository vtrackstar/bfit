"""Synthetic operator review, not a destructive operation or an HTTP route."""
import hashlib,json
from .store import connect
from .contracts import Hold
from .private_http import ident,exact
from .privacy_review import privacy_review,CLASSES
SYSTEMS={"training-sync","local-device","provider-auth","stripe","forms","mail","drive","backup"}
def review_deletion(tenant,owner,reviewer,*,expected,inventory,coverage,as_of,fictional=False):
    if fictional is not True or not ident(tenant) or not ident(owner) or not isinstance(reviewer,dict) or reviewer.get("role")!="operator" or reviewer.get("verified") is not True or reviewer.get("fresh") is not True or reviewer.get("tenant")!=tenant or not ident(reviewer.get("actor")) or type(expected) is not int or expected<0:raise Hold("operator review required")
    if not isinstance(coverage,dict) or set(coverage)!=SYSTEMS or any(v not in ("verified-empty","verified-reviewed","unresolved") for v in coverage.values()):raise Hold("system inventory required")
    request=dict(owner=owner,tenant=tenant,action="deletion",confirmed=True)
    identity=dict(actor=owner,tenant=tenant,role="client",verified=True,fresh=True)
    plan=privacy_review(request,identity,inventory,as_of)
    if plan["status"]!="fictional-review-plan":raise Hold("invalid privacy inventory")
    # All subsystems must be reconciled; a hold or continuing need blocks automatic purge.
    blocked=any(v=="unresolved" for v in coverage.values()) or any(i["disposition"]!="review-deletion" for i in plan["items"])
    state="review-blocked" if blocked else "eligible-for-rehearsal"
    evidence=hashlib.sha256(json.dumps(dict(coverage=coverage,inventory=inventory,as_of=as_of),sort_keys=True,ensure_ascii=False,separators=(",",":")).encode()).hexdigest()
    with connect() as db,db.transaction():
        db.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,58241009))",(tenant,))
        control=db.execute("SELECT state,revision FROM bfit_synthetic.app_training_sync_control WHERE tenant=%s AND owner_id=%s",(tenant,owner)).fetchone()
        row=db.execute("SELECT * FROM bfit_synthetic.app_account_deletion_review WHERE tenant=%s AND owner_id=%s",(tenant,owner)).fetchone()
        if not control or control["state"]!="deletion-review" or not row or row["control_revision"]!=control["revision"] or row["review_revision"]!=expected:raise Hold("review evidence changed")
        if db.execute("SELECT 1 FROM bfit_synthetic.app_account_access_fence WHERE tenant=%s AND owner_id=%s",(tenant,owner)).fetchone():raise Hold("access already fenced")
        db.execute("UPDATE bfit_synthetic.app_account_deletion_review SET state=%s,evidence_digest=%s,review_revision=review_revision+1 WHERE tenant=%s AND owner_id=%s",(state,evidence,tenant,owner))
    return dict(status=state,reviewRevision=expected+1,evidenceDigest=evidence,deleted=False,execute=False,releaseAdmission=False)

def fence_account(tenant,owner,reviewer,*,expected,evidence,confirmed=False,fictional=False):
    """Operator-only synthetic access revocation; no purge or external action."""
    if fictional is not True or confirmed is not True or not ident(tenant) or not ident(owner) or not isinstance(reviewer,dict) or reviewer.get("role")!="operator" or reviewer.get("verified") is not True or reviewer.get("fresh") is not True or reviewer.get("tenant")!=tenant or not ident(reviewer.get("actor")) or type(expected) is not int or expected<1 or not isinstance(evidence,str):raise Hold("explicit operator confirmation required")
    with connect() as db,db.transaction():
        db.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,58241009))",(tenant,))
        db.execute("SELECT pg_advisory_xact_lock(58241007)")
        row=db.execute("SELECT * FROM bfit_synthetic.app_account_deletion_review WHERE tenant=%s AND owner_id=%s",(tenant,owner)).fetchone()
        control=db.execute("SELECT state,revision FROM bfit_synthetic.app_training_sync_control WHERE tenant=%s AND owner_id=%s",(tenant,owner)).fetchone()
        if not row or not control or control["state"]!="deletion-review" or row["control_revision"]!=control["revision"] or row["state"]!="eligible-for-rehearsal" or row["review_revision"]!=expected or row["evidence_digest"]!=evidence:raise Hold("fresh eligible review required")
        prior=db.execute("SELECT review_revision,evidence_digest FROM bfit_synthetic.app_account_access_fence WHERE tenant=%s AND owner_id=%s",(tenant,owner)).fetchone()
        if prior and (prior["review_revision"]!=expected or prior["evidence_digest"]!=evidence):raise Hold("existing access fence requires review")
        db.execute("INSERT INTO bfit_synthetic.app_account_access_fence VALUES (%s,%s,%s,%s) ON CONFLICT DO NOTHING",(tenant,owner,expected,evidence))
        db.execute("DELETE FROM bfit_synthetic.app_session_authority WHERE tenant=%s AND actor=%s",(tenant,owner))
    return dict(status="fictional-access-fenced",deleted=False,productionEnabled=False)

def reconcile_restore_fences(db,expected,*,fictional=False):
    """Compare independent trusted deletion-fence inventory before reopening a restored DB.
    Missing, extra or conflicting evidence keeps restoration closed. No implicit repair."""
    if fictional is not True or not isinstance(expected,list):raise Hold("trusted fence inventory required")
    actual=[dict(r) for r in db.execute("SELECT tenant,owner_id,review_revision,evidence_digest FROM bfit_synthetic.app_account_access_fence ORDER BY tenant,owner_id")]
    if actual!=expected:raise Hold("restore access fence mismatch")
    for row in actual:
        if db.execute("SELECT 1 FROM bfit_synthetic.app_session_authority WHERE tenant=%s AND actor=%s",(row["tenant"],row["owner_id"])).fetchone():raise Hold("restored revoked session")
    return dict(status="fictional-fences-reconciled",count=len(actual),productionEnabled=False)
