"""Local only. Synthetic key/session, actual restricted SQL transaction."""
import os,json,secrets,subprocess,hmac,hashlib
from pathlib import Path
from psycopg.errors import InsufficientPrivilege
from .test_provider_sandbox_schema import A,B,X,Y
from .test_private_session_fence_fixture import S
from .advanced_shared_provider_head_loader_fixture import load,candidate_bytes
def qualify_sql_append(db,snap,review,commands_raw,scope):
    if os.environ.get("CI")!="true" or os.environ.get("BFIT_ADVANCED_PG17")!="1" or db.info.dbname!="bfit_synthetic" or db.info.host not in ("127.0.0.1","::1"):raise ValueError("isolated only")
    root=Path(__file__).resolve().parents[1]/"provider-sandbox"
    db.execute("CREATE SCHEMA extensions")
    db.execute("CREATE EXTENSION pgcrypto WITH SCHEMA extensions")
    db.execute((root/"candidates/portable_mixed_append_fixture.sql").read_text())
    key=secrets.token_bytes(32);kid="fixture-portable-append"
    now=db.execute("SELECT floor(extract(epoch from clock_timestamp())*1000)::bigint").fetchone()[0]
    db.execute("INSERT INTO bfit_mixed_key_fixture.keyring VALUES (%s,%s,%s,%s,%s,false)",(kid,key,now-1000,now+60000,now+120000))
    sec=now//1000
    claims=dict(sub=A,session_id=S,role="authenticated",aud="authenticated",iss="https://plymigufepnnlzgybpuh.supabase.co/auth/v1",is_anonymous=False,iat=sec,exp=sec+120)
    context=dict(account=X,subject=A,session=S,identityRevision=1,consentRevision=1,consentEpoch=1,issuedAt=now,expiresAt=now+30000,qaSessionVerified=True,writeAuthorized=False,releaseAdmission=False)
    packet=dict(snapshot=snap,review=review,commandsRaw=commands_raw,context=context,kid=kid,now=now,fixtureKey=key.hex())
    signed=json.loads(subprocess.check_output(["node",str(root/"check-portable-signed-append.fixture.mjs")],input=json.dumps(packet),text=True,timeout=30))
    assert signed["releaseAdmission"] is False
    # A valid test signature over deliberately wrong final digest must still
    # roll back after event insertion. The synthetic key stays in this process.
    bad=json.loads(signed["envelopeRaw"]);bad["finalDigest"]="0"*64
    raw=json.dumps(bad,separators=(",",":"))
    bad_final=dict(signed,envelopeRaw=raw,tag=hmac.new(key,("bfit-qa-portable-advanced-append-v1\n"+raw).encode(),hashlib.sha256).hexdigest())
    # Overlapping verification windows: old tickets remain verifiable after
    # issuance cutoff, new key signs fresh tickets. Revoked keys never admit.
    next_key=secrets.token_bytes(32);next_kid="fixture-portable-append-next"
    db.execute("INSERT INTO bfit_mixed_key_fixture.keyring VALUES (%s,%s,%s,%s,%s,false)",(next_kid,next_key,now-1000,now+60000,now+120000))
    rotated=json.loads(subprocess.check_output(["node",str(root/"check-portable-signed-append.fixture.mjs")],input=json.dumps(dict(packet,kid=next_kid,fixtureKey=next_key.hex())),text=True,timeout=30))
    db.execute("UPDATE bfit_mixed_key_fixture.keyring SET issue_until=%s WHERE kid=%s",(now+1,kid))
    post_cutoff=json.loads(signed["envelopeRaw"]);post_cutoff["issuedAt"]=now+1
    raw=json.dumps(post_cutoff,separators=(",",":"))
    late=dict(signed,envelopeRaw=raw,tag=hmac.new(key,("bfit-qa-portable-advanced-append-v1\n"+raw).encode(),hashlib.sha256).hexdigest())
    del packet,key,next_key
    def claims_bind(c=claims):
        db.execute("SELECT set_config('request.jwt.claim.sub',%s,true),set_config('request.jwt.claims',%s,true)",(c["sub"],json.dumps(c)))
    def clear():
        db.execute("SELECT set_config('bfit.training_subject','',true),set_config('bfit.training_account','',true)")
    def read():
        db.execute("SELECT set_config('bfit.training_subject',%s,true),set_config('bfit.training_account',%s,true)",(A,X))
        db.execute("SET LOCAL ROLE bfit_training_reader")
        try:return load(db,account=X,subject=A,scope=scope,fictional=True)
        finally:db.execute("RESET ROLE");clear()
    def submit(p=signed):
        db.execute("SET LOCAL ROLE authenticated")
        try:return db.execute("SELECT public.bfit_fixture_portable_append(%s,%s,%s)",(p["envelopeRaw"],p["tag"],p["bundleRaw"])).fetchone()[0]
        finally:db.execute("RESET ROLE")
    clear();claims_bind();before=read()
    db.execute("SET LOCAL ROLE authenticated")
    try:prior_inventory=db.execute("SELECT public.bfit_fixture_mixed_inventory(%s,1,1,1)",(X,)).fetchone()[0]
    finally:db.execute("RESET ROLE")
    hold=dict(status="review-required",releaseAdmission=False)
    for patch in (dict(tag="0"*64),dict(bundleRaw="[]"),dict(envelopeRaw=signed["envelopeRaw"]+" ")):
        assert submit(dict(signed,**patch))==hold
    claims_bind(dict(claims,session_id=B));assert submit()==hold;claims_bind()
    for sql,args in (("DELETE FROM auth.sessions WHERE id=%s",(S,)),("UPDATE bfit_training_candidate.consent SET enabled=false WHERE account_id=%s",(X,)),("UPDATE bfit_mixed_key_fixture.keyring SET revoked=true WHERE kid=%s",(kid,)),("UPDATE bfit_mixed_key_fixture.keyring SET issue_until=%s,verify_until=%s WHERE kid=%s",(now-500,now-100,kid))):
        with db.transaction(force_rollback=True):
            db.execute(sql,args);assert submit()==hold
    for role,statement in (("anon","SELECT public.bfit_fixture_portable_append(NULL,NULL,NULL)"),("service_role","SELECT public.bfit_fixture_portable_append(NULL,NULL,NULL)"),("authenticated","SELECT material FROM bfit_mixed_key_fixture.keyring"),("authenticated","INSERT INTO bfit_training_candidate.event(account_id,revision) VALUES (NULL,999)")):
        try:
            with db.transaction():
                db.execute("SET LOCAL ROLE "+role);db.execute(statement)
        except InsufficientPrivilege:pass
        else:raise AssertionError("private permission")
    assert read()==before
    assert submit(bad_final)==hold and submit(late)==hold and read()==before
    with db.transaction(force_rollback=True):
        db.execute("UPDATE bfit_mixed_key_fixture.keyring SET revoked=true WHERE kid=%s",(kid,))
        assert submit()==hold
        assert submit(rotated)["status"]=="fixture-committed"
    assert read()==before
    from .advanced_shared_deployment_gate_fixture import qualify_gate
    qualify_gate(db,signed,submit)
    expected=candidate_bytes(snap["stateRaw"],commands_raw)
    with db.transaction(force_rollback=True):
        result=submit()
        assert result==dict(status="fixture-committed",revision=snap["revision"]+len(json.loads(commands_raw)),digest=expected["digest"],releaseAdmission=False)
        after,rs=read()
        assert after["stateRaw"]==expected["stateRaw"] and after["digest"]==expected["digest"] and review["batchId"] in rs
        assert submit()==hold and read()==(after,rs)
        db.execute("SET LOCAL ROLE authenticated")
        try:inventory=db.execute("SELECT public.bfit_fixture_mixed_inventory(%s,1,1,1)",(X,)).fetchone()[0]
        finally:db.execute("RESET ROLE")
        assert inventory["status"]=="qa-inventory"
        subprocess.run(["node",str(root/"check-hosted-mixed-receipt.fixture.mjs")],input=json.dumps(dict(inventory=inventory,signed=signed)),text=True,timeout=30,check=True)
        subprocess.run(["node",str(root/"check-hosted-mixed-orchestration.fixture.mjs")],input=json.dumps(dict(before=prior_inventory,after=inventory,signed=signed,commands=json.loads(commands_raw))),text=True,timeout=40,check=True)
    assert read()==before
    clear();db.execute("SELECT set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claims','',true),set_config('bfit.training_subject',%s,true),set_config('bfit.training_account',%s,true)",(A,X))
    print("PORTABLE_SIGNED_SQL_APPEND_PASS; actual_webcrypto=true; exact_readback=true; revoked_key_denied=true; synthetic_auth=true; release_admission=false")
