"""Disposable PG17 only, synthetic claims; no real user auth or hosted RPC."""
import json,os,subprocess
from pathlib import Path
from psycopg.errors import InsufficientPrivilege
from .test_provider_sandbox_schema import A,B,X,Y
from .test_private_session_fence_fixture import S
def qualify_inventory(db,snapshot):
    if os.environ.get("CI")!="true" or os.environ.get("BFIT_ADVANCED_PG17")!="1" or db.info.dbname!="bfit_synthetic" or db.info.host not in ("127.0.0.1","::1"):raise ValueError("isolated only")
    root=Path(__file__).resolve().parents[1]/"provider-sandbox"
    db.execute((root/"candidates/mixed_inventory_reader_fixture.sql").read_text())
    db.execute((root/"candidates/mixed_history_export_fixture.sql").read_text())
    db.execute((root/"candidates/mixed_restore_review_fixture.sql").read_text())
    now=db.execute("SELECT floor(extract(epoch from clock_timestamp()))::bigint").fetchone()[0]
    claims=dict(sub=A,session_id=S,role="authenticated",aud="authenticated",iss="https://plymigufepnnlzgybpuh.supabase.co/auth/v1",is_anonymous=False,iat=now,exp=now+120)
    def bind(p=claims):
        db.execute("SELECT set_config('request.jwt.claim.sub',%s,true),set_config('request.jwt.claims',%s,true)",(p["sub"],json.dumps(p)))
    db.execute("SELECT set_config('bfit.training_subject','',true),set_config('bfit.training_account','',true)")
    def get(account=X,ir=1,cr=1,ep=1,role="authenticated"):
        db.execute("SET LOCAL ROLE "+role)
        try:return db.execute("SELECT public.bfit_fixture_mixed_inventory(%s,%s,%s,%s)",(account,ir,cr,ep)).fetchone()[0]
        finally:db.execute("RESET ROLE")
    hold=dict(status="review-required",releaseAdmission=False)
    bind();result=get();assert result["status"]=="qa-inventory"
    for kw in (dict(account=Y),dict(ir=2),dict(cr=2),dict(ep=2)):assert get(**kw)==hold
    for p in (dict(claims,session_id=B),dict(claims,is_anonymous=True),dict(claims,exp=now-1)):
        bind(p);assert get()==hold
    bind()
    for sql,args in (("DELETE FROM auth.sessions WHERE id=%s",(S,)),("UPDATE bfit_training_candidate.consent SET enabled=false WHERE account_id=%s",(X,)),("DELETE FROM bfit_training_candidate.event WHERE account_id=%s AND revision=%s",(X,snapshot["revision"]))):
        with db.transaction(force_rollback=True):
            db.execute(sql,args);assert get()==hold
    for role in ("anon","service_role"):
        try:
            with db.transaction():
                db.execute("SET LOCAL ROLE "+role)
                db.execute("SELECT public.bfit_fixture_mixed_inventory(%s,1,1,1)",(X,))
        except InsufficientPrivilege:pass
        else:raise AssertionError("unauthorized RPC")
    assert get()==result
    def export(account=X,ir=1,cr=1,ep=1,explicit=True):
        db.execute("SET LOCAL ROLE authenticated")
        try:return db.execute("SELECT public.bfit_fixture_mixed_export(%s,%s,%s,%s,%s)",(account,ir,cr,ep,explicit)).fetchone()[0]
        finally:db.execute("RESET ROLE")
    expected={**result,"status":"qa-training-export","completeAccountExport":False}
    assert export()==expected
    assert export(explicit=False)==hold and export(account=Y)==hold
    with db.transaction(force_rollback=True):
        db.execute("UPDATE bfit_account.identity SET lifecycle='paused',revision=2 WHERE account_id=%s",(X,))
        db.execute("UPDATE bfit_training_candidate.consent SET enabled=false,revision=2,epoch=2 WHERE account_id=%s",(X,))
        assert get(ir=2,cr=2,ep=2)==hold and export()==hold
        paused=export(ir=2,cr=2,ep=2)
        assert paused=={**expected,"identityRevision":2,"consentRevision":2,"consentEpoch":2}
        subprocess.run(["node",str(root/"check-portable-mixed-export.fixture.mjs")],input=json.dumps(dict(active=expected,paused=paused,snapshot=snapshot)),text=True,timeout=30,check=True)
        db.execute("DELETE FROM auth.sessions WHERE id=%s",(S,))
        assert export(ir=2,cr=2,ep=2)==hold
    with db.transaction(force_rollback=True):
        db.execute("UPDATE bfit_account.identity SET lifecycle='deletion-review',revision=2 WHERE account_id=%s",(X,))
        assert export(ir=2)==hold
    assert get()==result and export()==expected
    # Metadata review uses the existing table; no payload or apply authority.
    def restore(op="preview",handle=None,explicit=False,observation="a"*64,device=B):
        db.execute("SET LOCAL ROLE authenticated")
        try:return db.execute("SELECT public.bfit_fixture_mixed_restore(%s,%s,1,1,1,%s,%s,%s,%s,%s,%s)",(X,op,snapshot["revision"],snapshot["digest"],device,observation,handle,explicit)).fetchone()[0]
        finally:db.execute("RESET ROLE")
    with db.transaction(force_rollback=True):
        first=restore();second=restore()
        assert first["status"]==second["status"]=="restore-preview" and first["reviewDigest"]!=second["reviewDigest"]
        assert first["historyVerified"] is False and first["restoreAuthorized"] is False
        h=second["reviewDigest"]
        assert restore("confirm",first["reviewDigest"],True)==hold
        assert restore("confirm",h,True,observation="b"*64)==hold
        assert restore("confirm",h,False)==hold
        with db.transaction(force_rollback=True):
            db.execute("UPDATE bfit_training_candidate.restore_review SET body=jsonb_set(body,'{issuedAt}','0'::jsonb) WHERE account_id=%s",(X,))
            assert restore("confirm",h,True)==hold
        with db.transaction(force_rollback=True):
            db.execute("UPDATE bfit_training_candidate.consent SET enabled=false WHERE account_id=%s",(X,))
            assert restore("confirm",h,True)==hold
        with db.transaction(force_rollback=True):
            db.execute("DELETE FROM auth.sessions WHERE id=%s",(S,))
            assert restore("confirm",h,True)==hold
        copy=restore("confirm",h,True)
        assert copy["status"]=="restore-copy-reviewed" and copy["historyVerified"] is False and copy["applyAuthorized"] is False and "record" not in copy
        assert restore("confirm",h,True)==hold
        subprocess.run(["node",str(root/"check-hosted-mixed-restore.fixture.mjs")],input=json.dumps(dict(inventory=result,preview=second,confirmed=copy,snapshot=snapshot,device=B)),text=True,timeout=30,check=True)
        h=restore()["reviewDigest"];assert restore("cancel",h,True)["status"]=="restore-review-cancelled"
        assert restore("confirm",h,True)==hold
        assert get()==result
    subprocess.run(["node",str(root/"check-hosted-mixed-inventory.fixture.mjs")],input=json.dumps(dict(result=result,snapshot=snapshot)),text=True,timeout=30,check=True)
    db.execute("SELECT set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claims','',true),set_config('bfit.training_subject',%s,true),set_config('bfit.training_account',%s,true)",(A,X))
    print("MIXED_INVENTORY_SQL_TRANSPORT_PASS; current_session=true; restricted_reader=true; synthetic_claims=true; writes=false")
