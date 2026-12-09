"""Database role tests for mismatched subject/account bindings.
The candidate roles are trusted server-only, not end-user authentication.
"""
import json
import psycopg
from .contracts import require
from .test_provider_sandbox_schema import A,B,Y
from .provider_history_transaction_candidate import bind,require_unbound

def run(db):
    checks=0
    for role,tables in (
        ("bfit_training_writer",("head","anchor","event","consent")),
        ("bfit_training_linker",("head","anchor","initial_receipt","consent")),
        ("bfit_training_reader",("head","anchor","event","initial_receipt","consent","restore_review")),
        ("bfit_training_controller",("consent",)),
    ):
        db.execute("SET LOCAL ROLE "+role)
        require_unbound(db)
        # Y exists, remains active, and owns a fixture checkpoint. B is its
        # true subject. A is a different verified-account fixture.
        bind(db,B,Y)
        require(db.execute("SELECT account_id FROM bfit_training_candidate.consent").fetchone() is not None,"correct mapping hidden")
        if "head" in tables:
            require(db.execute("SELECT account_id FROM bfit_training_candidate.head").fetchone() is not None,"correct head hidden")
        bind(db,A,Y)
        for t in tables:
            require(db.execute("SELECT account_id FROM bfit_training_candidate."+t).fetchall()==[],"mismatched binding leaked: "+role+"/"+t)
            checks+=1
        if role=="bfit_training_writer":
            require(db.execute("UPDATE bfit_training_candidate.head SET revision=3 WHERE account_id=%s",(Y,)).rowcount==0,"mismatched head mutation")
            try:
                with db.transaction():
                    db.execute("INSERT INTO bfit_training_candidate.event VALUES (%s,2,'fixture-wrong-map',%s,%s,%s,'{}')",(Y,"a"*64,"b"*64,"c"*64))
            except psycopg.errors.InsufficientPrivilege:pass
            else:raise AssertionError("mismatched event insert admitted")
            checks+=2
        if role=="bfit_training_controller":
            require(db.execute("UPDATE bfit_training_candidate.consent SET enabled=false WHERE account_id=%s",(Y,)).rowcount==0,"mismatched consent mutation")
            checks+=1
        # Missing subject must also fail, even if the account remains set.
        bind(db,"",Y)
        require(db.execute("SELECT account_id FROM bfit_training_candidate.consent").fetchall()==[],"unbound subject leaked consent")
        checks+=1
        bind(db,"","");require_unbound(db)
        db.execute("RESET ROLE")
    require(db.execute("SELECT revision FROM bfit_training_candidate.head WHERE account_id=%s",(Y,)).fetchone()["revision"]==1,"rival changed")
    require(db.execute("SELECT enabled,revision,epoch FROM bfit_training_candidate.consent WHERE account_id=%s",(Y,)).fetchone()==dict(enabled=True,revision=1,epoch=2),"rival consent changed")
    print(json.dumps(dict(audit="provider-history-role-binding-candidate",checks=checks,matchingOwnerVisible=True,mismatchedBindingsDenied=True,missingSubjectDenied=True,rivalPreserved=True,actualProviderSession=False,releaseAdmission=False)))
