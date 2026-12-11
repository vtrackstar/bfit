"""Fictional key lifecycle qualification only; no hosted connector or credentials.
Run inside the exact provider-shaped PG17 staging fixture. All rows roll back.
"""
import hashlib,hmac,json
from psycopg.errors import UniqueViolation
from .advanced_shared_deployment_gate_fixture import local
PIN="35793e5feb085106e4875ae6acee93d96a650d5e"
DOMAINS={"advanced-append":"bfit-qa-portable-advanced-append-v1","mixed-transition":"bfit-qa-portable-mixed-transition-v1"}
KEYRING="bfit_mixed_key_fixture.keyring"
def qualify_keys(db,admin):
    local(db)
    if admin!="fixture_package_admin":raise ValueError("modeled administrator only")
    assert db.execute("SELECT count(*) FROM "+KEYRING).fetchone()[0]==0
    assert db.execute("SELECT count(*) FROM bfit_mixed_gate_fixture.admission").fetchone()[0]==0
    before=db.execute("SELECT count(*) FROM bfit_training_candidate.consent c JOIN bfit_account.identity i USING(account_id) JOIN bfit_account.qa_native_subject q ON q.subject=i.auth_subject WHERE c.enabled").fetchone()[0]
    assert before==0
    # These are fixed, public synthetic values, NEVER reusable credentials.
    ak,tk,rk=(bytes([n])*32 for n in (17,34,51))
    append,transition,rotated=("fixture-qa-append","fixture-qa-transition","fixture-qa-rotated")
    def clock():
        return db.execute("SELECT floor(extract(epoch from clock_timestamp())*1000)::bigint").fetchone()[0]
    def verify(kid,purpose,material,**patch):
        t=clock()
        e=dict(purpose=purpose,build=PIN,kid=kid,issuedAt=t,expiresAt=t+15000)
        e.update(patch)
        raw=json.dumps(e,separators=(",",":"))
        tag=hmac.new(material,(DOMAINS[purpose]+"\n"+raw).encode(),hashlib.sha256).hexdigest()
        return db.execute("SELECT bfit_mixed_key_fixture.verify_append(%s,%s)",(raw,tag)).fetchone()[0]
    def insert(kid,material,purpose,start,end):
        db.execute("INSERT INTO "+KEYRING+"(kid,material,issue_from,issue_until,verify_until,revoked,purpose) VALUES (%s,%s,%s,%s,%s,false,%s)",(kid,material,start,end,end+30000,purpose))
    with db.transaction(force_rollback=True):
        db.execute("SET SESSION AUTHORIZATION "+admin)
        try:
            assert db.execute("SELECT NOT rolsuper AND rolcreaterole FROM pg_roles WHERE rolname=current_user").fetchone()[0]
            for role in ("anon","authenticated","service_role"):
                assert db.execute("SELECT NOT has_table_privilege(%s,%s,'SELECT,INSERT,UPDATE,DELETE') AND NOT has_function_privilege(%s,'bfit_mixed_key_fixture.verify_append(text,text)','EXECUTE')",(role,KEYRING,role)).fetchone()[0]
            assert not verify(append,"advanced-append",ak)
            start=clock()-1000;end=start+900000
            insert(append,ak,"advanced-append",start,end)
            insert(transition,tk,"mixed-transition",start,end)
            assert verify(append,"advanced-append",ak)
            assert verify(transition,"mixed-transition",tk)
            assert not verify(transition,"advanced-append",tk)
            assert not verify(append,"mixed-transition",ak)
            assert not verify(append,"advanced-append",tk)
            assert not verify(append,"advanced-append",ak,build="0"*40)
            now=clock()
            assert not verify(append,"advanced-append",ak,issuedAt=now-60000,expiresAt=now-30000)
            assert not verify(append,"advanced-append",ak,issuedAt=now+10000,expiresAt=now+20000)
            assert not verify(append,"advanced-append",ak,issuedAt=now-1,expiresAt=now+60000)
            try:
                with db.transaction():
                    insert("fixture-qa-duplicate",ak,"mixed-transition",start,end)
            except UniqueViolation:pass
            else:raise AssertionError("duplicate material accepted")
            # Retain exact signed old ticket while rotating; revocation must deny
            # it even though it would otherwise remain within its validity window.
            now=clock()
            oldraw=json.dumps(dict(purpose="advanced-append",build=PIN,kid=append,issuedAt=now,expiresAt=now+30000),separators=(",",":"))
            oldtag=hmac.new(ak,(DOMAINS["advanced-append"]+"\n"+oldraw).encode(),hashlib.sha256).hexdigest()
            def old():return db.execute("SELECT bfit_mixed_key_fixture.verify_append(%s,%s)",(oldraw,oldtag)).fetchone()[0]
            assert old()
            insert(rotated,rk,"advanced-append",start,end)
            assert old() and verify(rotated,"advanced-append",rk)
            assert db.execute("UPDATE "+KEYRING+" SET revoked=true WHERE kid=%s AND purpose='advanced-append'",(append,)).rowcount==1
            assert not old() and not verify(append,"advanced-append",ak)
            assert verify(rotated,"advanced-append",rk) and verify(transition,"mixed-transition",tk)
            # Closing the issue window rejects fresh issuance; verifier still
            # accepts already-issued tickets until their deadline unless revoked.
            assert db.execute("UPDATE "+KEYRING+" SET issue_until=%s WHERE kid=%s",(clock()-1,rotated)).rowcount==1
            assert not verify(rotated,"advanced-append",rk)
            assert db.execute("UPDATE "+KEYRING+" SET revoked=true WHERE kid IN (%s,%s)",(rotated,transition)).rowcount==2
            assert not verify(rotated,"advanced-append",rk) and not verify(transition,"mixed-transition",tk)
            assert db.execute("SELECT count(*) FROM "+KEYRING+" WHERE NOT revoked").fetchone()[0]==0
            assert db.execute("SELECT count(*) FROM bfit_mixed_gate_fixture.admission").fetchone()[0]==0
            assert db.execute("SELECT count(*) FROM bfit_training_candidate.consent c JOIN bfit_account.identity i USING(account_id) JOIN bfit_account.qa_native_subject q ON q.subject=i.auth_subject WHERE c.enabled").fetchone()[0]==0
            assert db.execute("DELETE FROM "+KEYRING+" WHERE kid IN (%s,%s,%s) AND revoked",(append,transition,rotated)).rowcount==3
            assert db.execute("SELECT count(*) FROM "+KEYRING).fetchone()[0]==0
        finally:
            db.execute("RESET SESSION AUTHORIZATION")
    assert db.execute("SELECT count(*) FROM "+KEYRING).fetchone()[0]==0
    assert db.execute("SELECT count(*) FROM bfit_mixed_gate_fixture.admission").fetchone()[0]==0
    print("MIXED_QA_KEY_LIFECYCLE_PASS; modeled_admin=true; purpose_bound=true; revoked_old_ticket_denied=true; training_mutation=false; synthetic_only=true")
