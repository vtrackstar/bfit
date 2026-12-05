"""Read-only, version-bound product-change review; never writes source systems."""
from .product_lifecycle import current,Terms,validate_terms,open_commitments,MODELS,Hold,require,canon,NEXT
from hashlib import sha256
import json
COMMON=("catalog","historical_terms","private_workbook","capacity","financial_reporting","customer_communications","regression")
MODEL_IMPACTS={
 "individual_program":("questionnaire","programming_lab","exercise_reference","stripe","delivery"),
 "video_pack":("questionnaire","video_privacy","credit_ledger","stripe","delivery"),
 "individual_coaching":("questionnaire","programming_lab","subscription_agreement","stripe","delivery"),
 "digital_download":("access_entitlement","asset_version","payment_adapter","delivery"),
 "course":("access_entitlement","course_version","payment_adapter","delivery"),
 "membership":("access_entitlement","subscription_agreement","payment_adapter","cancellation"),
 "affiliate":("disclosure","external_partner","commission_reconciliation"),
 "licensing":("contract_terms","organization_access","invoice_reconciliation"),
 "group_coaching":("questionnaire","group_schedule","participant_privacy","subscription_agreement","payment_adapter"),
}
def preview(db,key,expected_revision,*,operation,proposed_terms=None,fictional=False):
    require(fictional is True,"fictional_only")
    row=current(db,key)
    require(row is not None and row["revision"]==expected_revision,"stale_or_unknown_revision")
    require(operation in ("revise","pause","resume_review","retire","finalize_retirement"),"unknown_operation")
    target={"revise":"proposed","pause":"paused","resume_review":"review_ready","retire":"retiring","finalize_retirement":"retired"}[operation]
    before=Terms(**json.loads(row["terms_json"]))
    if operation=="revise":
        require(row["state"] in ("proposed","review_ready","simulated_available","paused"),"invalid_transition")
        validate_terms(row["model"],proposed_terms)
        require(before!=proposed_terms,"no_terms_change")
    else:
        require(proposed_terms is None and target in NEXT[row["state"]],"invalid_transition")
        proposed_terms=before
    old=vars(before);new=vars(proposed_terms)
    differences={k:{"before":old[k],"after":new[k]} for k in old if old[k]!=new[k]}
    obligations=open_commitments(db,key)
    result=dict(environment="synthetic",key=key,revision=expected_revision,source_digest=row["digest"],operation=operation,
        target_state=target,differences=differences,open_commitments=obligations,
        affected_systems=list(dict.fromkeys(COMMON+MODEL_IMPACTS[row["model"]])),
        blockers=["outstanding_obligations"] if target=="retired" and obligations else [],
        adapter_fixture_available=MODELS[row["model"]][3],requires_owner_review=True,auto_action=False)
    return result|{"preview_digest":sha256(canon(result).encode()).hexdigest()}
