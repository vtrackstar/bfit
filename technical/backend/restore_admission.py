"""Synthetic restore admission: compare a trusted external deletion ledger, not backup self-report.
No repair, production recovery, or authorization. The calling operator must obtain the
expected ledger from an independently protected current authority.
"""
import hashlib,json,hmac
from psycopg import sql
from .contracts import Hold
from .account_deletion_review import reconcile_restore_fences
from .training_erasure import TABLES

def ledger(db):
    return dict(fences=[dict(r) for r in db.execute("SELECT tenant,owner_id,review_revision,evidence_digest FROM bfit_synthetic.app_account_access_fence ORDER BY tenant,owner_id")],
                erasures=[dict(r) for r in db.execute("SELECT tenant,owner_id,evidence_digest,counts FROM bfit_synthetic.app_training_erasure_receipt ORDER BY tenant,owner_id")])
def checksum(value):
    return hashlib.sha256(json.dumps(value,sort_keys=True,separators=(",",":"),ensure_ascii=False).encode()).hexdigest()

def verify_restored(db,expected,expected_digest,*,fictional=False):
    if fictional is not True or not isinstance(expected,dict) or set(expected)!={"fences","erasures"} or not isinstance(expected["fences"],list) or not isinstance(expected["erasures"],list) or not isinstance(expected_digest,str) or not hmac.compare_digest(checksum(expected),expected_digest):raise Hold("trusted restore ledger required")
    reconcile_restore_fences(db,expected["fences"],fictional=True)
    if ledger(db)!=expected:raise Hold("restore deletion ledger mismatch")
    for row in expected["erasures"]:
        for table in TABLES:
            if db.execute(sql.SQL("SELECT 1 FROM bfit_synthetic.{} WHERE tenant=%s AND owner_id=%s LIMIT 1").format(sql.Identifier(table)),(row["tenant"],row["owner_id"])).fetchone():raise Hold("erased training restored")
    return dict(status="fictional_restore_ledger_reconciled",fences=len(expected["fences"]),erasures=len(expected["erasures"]),productionRecoveryVerified=False,openAuthorized=False)
