"""Verify isolated restored fixture against original, including historical rows."""
import json,hashlib
import psycopg
from psycopg.rows import dict_row
from psycopg.conninfo import conninfo_to_dict
from psycopg import sql
from .store import connect,summarize
from .contracts import FIELDS
def fingerprints(db):
    out={}
    for table in ("batches","offers",*FIELDS,"app_delivery_evidence","app_intent_admission","app_progress_summary","app_progress_recovery","app_session_authority","app_session_proof","app_session_generation","app_training_sync_receipt","app_training_sync_snapshot","app_training_sync_control","app_training_sync_blob","app_training_sync_manifest","app_training_sync_manifest_row","app_account_deletion_review","app_account_access_fence"):
        q=sql.SQL("SELECT row_to_json(t)::text AS v FROM bfit_synthetic.{} t ORDER BY row_to_json(t)::text").format(sql.Identifier(table))
        h=hashlib.sha256();n=0
        for r in db.execute(q):
            h.update(r["v"].encode()+b"\n");n+=1
        out[table]=(n,h.hexdigest())
    out["migrations"]=[dict(r) for r in db.execute("SELECT * FROM public.bfit_synthetic_migrations ORDER BY version")]
    return out
def verify():
    import os
    cfg=conninfo_to_dict(os.environ["BFIT_SYNTHETIC_DSN"])
    with connect() as source:
        cfg["dbname"]="bfit_synthetic_restore"
        with psycopg.connect(**cfg,hostaddr=cfg["host"],row_factory=dict_row,autocommit=True) as restored:
            a=fingerprints(source);b=fingerprints(restored)
            assert a==b,"restore content mismatch"
            from .account_deletion_review import reconcile_restore_fences
            fences=[dict(r) for r in source.execute("SELECT * FROM bfit_synthetic.app_account_access_fence ORDER BY tenant,owner_id")]
            reconcile_restore_fences(restored,fences,fictional=True)
            assert summarize(source)==summarize(restored),"restore aggregate mismatch"
            return {"status":"synthetic_restore_verified","tables":len(a)-1,"revision":summarize(restored)["revision"],"production_recovery_verified":False}
if __name__=="__main__":print(json.dumps(verify(),indent=2))
