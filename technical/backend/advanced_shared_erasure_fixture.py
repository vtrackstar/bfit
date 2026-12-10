"""Pure CI fixture: reviewed training erasure, not account deletion or secure erase."""
from .advanced_shared_history_fixture import validate
from .nine_family_server_preflight import exact,integer,raw_digest

def erase_review(state,*,trusted_head,trusted_account,trusted_review,confirmed=False,fictional=False):
    a=validate(state)
    scope=a["scope"]
    head=dict(scope=scope,generation=a["generation"],revision=a["revision"],digest=raw_digest(a))
    if fictional is not True or confirmed is not True or trusted_head!=head:raise ValueError("review boundary")
    if not exact(trusted_account,("scope","generation","identityRevision","sessionActive","verified","lifecycle","syncEnabled","retentionHold")) or trusted_account["scope"]!=scope or not integer(trusted_account["generation"]) or trusted_account["generation"]!=a["generation"] or not integer(trusted_account["identityRevision"]) or trusted_account["sessionActive"] is not True or trusted_account["verified"] is not True or trusted_account["lifecycle"]!="deletion-review" or trusted_account["syncEnabled"] is not False or trusted_account["retentionHold"] is not False:raise ValueError("account boundary")
    expected=dict(head=head,identityRevision=trusted_account["identityRevision"],purpose="erase-training",confirmed=True)
    if trusted_review!=expected or a["generation"]>=2**53-1:raise ValueError("erase review held")
    # No prior training digest or records survive in the replacement head.
    return validate(dict(format=1,scope=scope,generation=a["generation"]+1,revision=0,native=[],advanced=[]))

def verify_tombstone(state,*,trusted_generation):
    a=validate(state)
    if not integer(trusted_generation) or a["generation"]!=trusted_generation or a["revision"]!=0 or a["native"] or a["advanced"]:raise ValueError("not erased generation")
    return dict(generation=a["generation"],trainingErased=True,accountDeleted=False,writeAuthorized=False,releaseAdmission=False)
