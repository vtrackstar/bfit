"""Reject a restored stale fence or revived erased history; no repair."""
import copy,json
from .contracts import Hold,require
from .test_provider_sandbox_schema import X,Y
from .initial_nine_link_durable import hash_value
from .provider_history_backup_admission_candidate import verify

def run(db,evidence,counts):
    fence=dict(account=X,identityRevision=5,consentRevision=5,epoch=6)
    ledger=dict(scope="fictional-provider-deletion-ledger-v1",generation=7,observedAt=1000,fences=[fence],erasures=[dict(fence,evidenceDigest=hash_value(evidence),counts=counts)])
    seal=hash_value(ledger)
    def check(l=ledger,s=seal,minimum=7,now=1001):
        return verify(db,l,s,minimum,now,fictional=True)
    def denied(fn,reason):
        try:fn()
        except Hold as exc:
            require(str(exc)==reason,"unexpected backup denial: "+str(exc));return
        raise AssertionError("expected hold")
    require(check()["status"]=="fictional-deletion-ledger-reconciled","current ledger failed")
    denied(lambda:check(minimum=8),"current independent ledger required")
    denied(lambda:check(now=1121),"current independent ledger required")
    denied(lambda:check(s="a"*64),"ledger seal mismatch")
    missing=dict(ledger,fences=[],erasures=[])
    denied(lambda:check(missing,hash_value(missing)),"deletion fence inventory mismatch")
    with db.transaction(force_rollback=True):
        db.execute("UPDATE bfit_account.identity SET lifecycle='active',revision=1 WHERE account_id=%s",(X,))
        denied(check,"deletion fence inventory mismatch")
    with db.transaction(force_rollback=True):
        db.execute("UPDATE bfit_training_candidate.consent SET enabled=true WHERE account_id=%s",(X,))
        denied(check,"deletion consent fence missing")
    with db.transaction(force_rollback=True):
        db.execute("DELETE FROM bfit_training_candidate.erasure_receipt WHERE account_id=%s",(X,))
        denied(check,"erasure receipt inventory mismatch")
    with db.transaction(force_rollback=True):
        # Inject a stale backup's first head and anchor; fixture-only.
        db.execute("INSERT INTO bfit_training_candidate.head(account_id,revision,generation,digest) SELECT %s,revision,generation,digest FROM bfit_training_candidate.head WHERE account_id=%s",(X,Y))
        db.execute("INSERT INTO bfit_training_candidate.anchor(account_id,revision,digest,body) SELECT %s,revision,digest,body FROM bfit_training_candidate.anchor WHERE account_id=%s",(X,Y))
        denied(check,"erased history reappeared")
    # Test current-looking but inconsistent independent ledger evidence.
    duplicate=dict(ledger,fences=[fence,fence])
    denied(lambda:check(duplicate,hash_value(duplicate)),"duplicate or unordered fences")
    wrong_epoch=dict(ledger,erasures=[dict(ledger["erasures"][0],epoch=5)])
    denied(lambda:check(wrong_epoch,hash_value(wrong_epoch)),"invalid erasure ledger")
    wrong_counts=dict(ledger,erasures=[dict(ledger["erasures"][0],counts=dict(counts,head=2))])
    denied(lambda:check(wrong_counts,hash_value(wrong_counts)),"erasure receipt inventory mismatch")
    denied(lambda:check(now=999),"current independent ledger required")
    with db.transaction(force_rollback=True):
        db.execute("UPDATE bfit_training_candidate.consent SET epoch=epoch+1 WHERE account_id=%s",(X,))
        denied(check,"deletion fence inventory mismatch")
    with db.transaction(force_rollback=True):
        db.execute("UPDATE bfit_training_candidate.erasure_receipt SET evidence_digest=%s WHERE account_id=%s",("b"*64,X))
        denied(check,"erasure receipt inventory mismatch")
    require(check()["status"]=="fictional-deletion-ledger-reconciled","rehearsal left changes")
    require(db.execute("SELECT revision FROM bfit_training_candidate.head WHERE account_id=%s",(Y,)).fetchone()["revision"]==1,"rival changed")
    print(json.dumps(dict(audit="provider-history-backup-admission-candidate",independentLedger=True,staleLedgerDenied=True,missingFenceDenied=True,missingReceiptDenied=True,revivedHistoryDenied=True,denials=14,rivalPreserved=True,readOnly=True,actualIndependentBackup=False,restoreAdmission=False,releaseAdmission=False)))
