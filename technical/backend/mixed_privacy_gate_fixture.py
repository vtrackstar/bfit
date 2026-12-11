"""Default-off independent restore-review gate. Disposable qualification only.
No host connection or public authorization. Exact staged function pins.
"""
import hashlib
from psycopg.errors import CheckViolation,InsufficientPrivilege
from .advanced_shared_deployment_gate_fixture import local,install
from .test_provider_sandbox_schema import A,X,Y
G="bfit_mixed_gate_fixture.admission"
GATE="bfit_mixed_gate_fixture.allowed(uuid,uuid,text)"
RESTORE="bfit_account.fixture_mixed_restore(uuid,text,bigint,bigint,bigint,bigint,text,uuid,text,text,boolean)"
PINS={GATE:"fac51f43faa5343437290f5b06c288e72093fcce81d74eeea20c54afc0dd4c48",RESTORE:"c8c661744596c664a2cc1d951c43557c8e86b90c1930850f0669498ed99da69a"}
HOLD=dict(status="review-required",releaseAdmission=False)
def source(db,sig):
    return db.execute("SELECT pg_get_functiondef(%s::regprocedure)",(sig,)).fetchone()[0]
def patch(text,old,new):
    if text.count(old)!=1:raise ValueError("privacy source mismatch")
    return text.replace(old,new)
def bodies(db,strict):
    g,r=(source(db,s) for s in (GATE,RESTORE))
    if strict:
        for sig,body in ((GATE,g),(RESTORE,r)):
            assert hashlib.sha256(body.encode()).hexdigest()==PINS[sig],"hosted privacy pin mismatch: "+sig
    gn=patch(g,"mode NOT IN ('read','write')","mode NOT IN ('read','write','restore')")
    gn=patch(gn,"RETURN g.read_enabled AND (mode='read' OR g.write_enabled);","RETURN g.read_enabled AND CASE mode WHEN 'read' THEN true WHEN 'write' THEN g.write_enabled WHEN 'restore' THEN g.restore_enabled ELSE false END;")
    rn=patch(r,"allowed(p_account,sub,'write')","allowed(p_account,sub,'restore')")
    return gn,rn
def stage(db,strict=True,role_switch=False):
    local(db)
    g,r=bodies(db,strict)
    if role_switch:db.execute("SET LOCAL ROLE bfit_fixture_mixed_gate_owner")
    db.execute("ALTER TABLE "+G+" ADD COLUMN restore_enabled boolean NOT NULL DEFAULT false, ADD CONSTRAINT mixed_restore_requires_read CHECK(NOT restore_enabled OR read_enabled)")
    db.execute(g)
    if role_switch:
        db.execute("RESET ROLE")
        assert not db.execute("SELECT has_schema_privilege('bfit_training_reader','bfit_account','CREATE')").fetchone()[0]
        db.execute("GRANT CREATE ON SCHEMA bfit_account TO bfit_training_reader; SET LOCAL ROLE bfit_training_reader")
    db.execute(r)
    if role_switch:
        db.execute("RESET ROLE; REVOKE CREATE ON SCHEMA bfit_account FROM bfit_training_reader")
        assert not db.execute("SELECT has_schema_privilege('bfit_training_reader','bfit_account','CREATE')").fetchone()[0]
def qualify_catalog(db,admin,temp,restore):
    local(db)
    def acl():
        return db.execute("SELECT p.oid,p.proowner,p.proacl,p.prosecdef,p.proconfig FROM pg_proc p WHERE p.oid IN (%s::regprocedure,%s::regprocedure) ORDER BY p.oid",(GATE,RESTORE)).fetchall()
    baseline=acl()
    with db.transaction(force_rollback=True):
        db.execute("SET SESSION AUTHORIZATION "+admin)
        db.execute(temp())
        stage(db,role_switch=True)
        db.execute(restore())
        db.execute("RESET SESSION AUTHORIZATION")
        assert acl()==baseline
        assert db.execute("SELECT count(*) FROM "+G).fetchone()[0]==0
        assert db.execute("SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE oid=%s::regclass",(G,)).fetchone()[0]
        for role in ("anon","authenticated","service_role"):
            assert db.execute("SELECT NOT has_table_privilege(%s,%s,'SELECT,INSERT,UPDATE,DELETE') AND NOT has_column_privilege(%s,%s,'restore_enabled','UPDATE') AND NOT has_function_privilege(%s,%s,'EXECUTE')",(role,G,role,G,role,GATE)).fetchone()[0]
        assert db.execute("SELECT column_default,is_nullable FROM information_schema.columns WHERE table_schema='bfit_mixed_gate_fixture' AND table_name='admission' AND column_name='restore_enabled'").fetchone()==("false","NO")
    assert acl()==baseline
    assert db.execute("SELECT count(*) FROM information_schema.columns WHERE table_schema='bfit_mixed_gate_fixture' AND table_name='admission' AND column_name='restore_enabled'").fetchone()[0]==0
    print("MIXED_PRIVACY_GATE_CATALOG_PASS; exact_pins=true; unchanged_acl=true; default_off=true")
def qualify_restore(db,account,subject,rival,revision,digest,submit,inventory):
    local(db)
    before=inventory()
    with db.transaction(force_rollback=True):
        install(db)
        stage(db,strict=False)
        def review(op="preview",handle=None,explicit=False,aid=account,observation="1"*64):
            db.execute("SET LOCAL ROLE authenticated")
            try:
                return db.execute("SELECT public.bfit_fixture_mixed_restore(%s,%s,1,1,1,%s,%s,%s,%s,%s,%s)",(aid,op,revision,digest,"44444444-4444-4444-8444-444444444444",observation,handle,explicit)).fetchone()[0]
            finally:db.execute("RESET ROLE")
        assert review()==HOLD and submit()==HOLD
        db.execute("INSERT INTO "+G+"(account_id,subject,read_enabled) VALUES (%s,%s,true)",(account,subject))
        assert review()==HOLD and submit()==HOLD
        try:
            with db.transaction():
                db.execute("UPDATE "+G+" SET read_enabled=false,restore_enabled=true")
        except CheckViolation:pass
        else:raise AssertionError("restore without read")
        db.execute("UPDATE "+G+" SET restore_enabled=true")
        # Check the gate itself, not only a previously committed stale append.
        assert db.execute("SELECT bfit_mixed_gate_fixture.allowed(%s,%s,'read'), bfit_mixed_gate_fixture.allowed(%s,%s,'write'), bfit_mixed_gate_fixture.allowed(%s,%s,'restore')",(account,subject,account,subject,account,subject)).fetchone()==(True,False,True)
        assert review(aid=rival)==HOLD
        prior=review()
        assert prior["status"]=="restore-preview" and prior["restoreAuthorized"] is False
        handle=prior["reviewDigest"]
        assert review("confirm",handle,True,observation="2"*64)==HOLD
        done=review("confirm",handle,True)
        assert done["status"]=="restore-copy-reviewed" and done["applyAuthorized"] is False and done["trainingAuthorized"] is False
        assert review("confirm",handle,True)==HOLD
        assert submit()==HOLD and inventory()==before
        prior=review()
        assert review("cancel",prior["reviewDigest"],True)["status"]=="restore-review-cancelled"
        assert review("confirm",prior["reviewDigest"],True)==HOLD
        prior=review()
        db.execute("UPDATE "+G+" SET restore_enabled=false")
        assert review("cancel",prior["reviewDigest"],True)==HOLD
        assert submit()==HOLD and inventory()==before
    assert inventory()==before
    print("MIXED_PRIVACY_GATE_RESTORE_PASS; separate_metadata_authority=true; no_workout_write=true; one_time_handle=true; synthetic_only=true")
