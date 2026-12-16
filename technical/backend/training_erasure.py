"""Physical erasure rehearsal for fictional synchronized cloud workout rows only."""
from psycopg import sql
from psycopg.types.json import Jsonb
from .store import connect
from .contracts import Hold
from .private_http import ident
TABLES=("app_training_sync_manifest_row","app_training_sync_manifest","app_training_sync_blob","app_training_sync_snapshot","app_training_sync_receipt")
def erase_training(tenant,owner,reviewer,*,evidence,confirmed=False,fictional=False):
    if fictional is not True or confirmed is not True or not ident(tenant) or not ident(owner) or not isinstance(reviewer,dict) or reviewer.get("role")!="operator" or reviewer.get("tenant")!=tenant or reviewer.get("verified") is not True or reviewer.get("fresh") is not True or not ident(reviewer.get("actor")):raise Hold("operator confirmation required")
    with connect() as db,db.transaction():
        db.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,58241009))",(tenant,))
        db.execute("SELECT pg_advisory_xact_lock(58241007)")
        f=db.execute("""SELECT f.evidence_digest FROM bfit_synthetic.app_account_access_fence f
            JOIN bfit_synthetic.app_account_deletion_review r USING(tenant,owner_id)
            JOIN bfit_synthetic.app_training_sync_control c USING(tenant,owner_id)
            WHERE f.tenant=%s AND f.owner_id=%s AND r.state='eligible-for-rehearsal'
            AND r.review_revision=f.review_revision AND r.evidence_digest=f.evidence_digest
            AND c.state='deletion-review' AND c.revision=r.control_revision""",(tenant,owner)).fetchone()
        if not f or f["evidence_digest"]!=evidence:raise Hold("matching fenced review required")
        prior=db.execute("SELECT evidence_digest,counts FROM bfit_synthetic.app_training_erasure_receipt WHERE tenant=%s AND owner_id=%s",(tenant,owner)).fetchone()
        if prior:
            if prior["evidence_digest"]!=evidence:raise Hold("erasure evidence mismatch")
            for table in TABLES:
                if db.execute(sql.SQL("SELECT 1 FROM bfit_synthetic.{} WHERE tenant=%s AND owner_id=%s LIMIT 1").format(sql.Identifier(table)),(tenant,owner)).fetchone():raise Hold("erased records reappeared")
            return dict(status="fictional-erasure-replay",counts=prior["counts"],completeAccountDeletion=False,productionEnabled=False)
        for key,value in (("tenant",tenant),("owner",owner),("evidence",evidence)):
            db.execute("SELECT set_config(%s,%s,true)",("bfit.erasure_"+key,value))
        counts={}
        for table in TABLES:
            counts[table]=db.execute(sql.SQL("DELETE FROM bfit_synthetic.{} WHERE tenant=%s AND owner_id=%s").format(sql.Identifier(table)),(tenant,owner)).rowcount
        db.execute("INSERT INTO bfit_synthetic.app_training_erasure_receipt VALUES (%s,%s,%s,%s)",(tenant,owner,evidence,Jsonb(counts)))
    return dict(status="fictional-training-erased",counts=counts,completeAccountDeletion=False,productionEnabled=False)
