"""CI-only transition qualification. Synthetic native rows (transport shape),
not nine-family semantic admission or actual hosted account."""
import os,json,secrets,subprocess,hmac,hashlib
from pathlib import Path
from psycopg.types.json import Jsonb
from .test_provider_sandbox_schema import A,B,X,Y
from .test_private_session_fence_fixture import S
from .advanced_shared_provider_append_fixture import install_session
from .advanced_shared_provider_head_loader_fixture import load
from .nine_family_server_preflight import KEYS,raw_digest
from .history_delta_rehearsal import event as native_event,apply as native_apply
from .history_shadow_rehearsal import fingerprint
from .training_sync_snapshot import digest
P="bfit_training_candidate"
def qualify_transition(db,inv,commands,scope):
    if os.environ.get("CI")!="true" or os.environ.get("BFIT_ADVANCED_PG17")!="1" or db.info.dbname!="bfit_synthetic" or db.info.host not in ("127.0.0.1","::1"):raise ValueError("isolated only")
    root=Path(__file__).resolve().parents[1]/"provider-sandbox"
    # Existing smaller fixture is not an actual hosted nine-family anchor.
    # Use all nine raw keys with fictional transport values in a savepoint.
    original=dict(inv["anchors"][0]["body"]["rows"])
    rows=[[k,original.get(k,"{}")] for k in sorted(KEYS)]
    assert len(rows)==9
    with db.transaction(force_rollback=True):
        db.execute("RESET ROLE")
        db.execute("SELECT set_config('bfit.training_subject','',true),set_config('bfit.training_account','',true)")
        install_session(db)
        for file,start_name,end_marker in (
            ("bfit_admitted_qa_history_first_link-applied-20261210065910.sql","qa_canonical_nine","REVOKE ALL ON FUNCTION bfit_account.qa_canonical_nine"),
            ("bfit_admitted_qa_history_increment-applied-20261210071819.sql","qa_weekend_delta","REVOKE ALL ON FUNCTION bfit_account.qa_weekend_delta"),
        ):
            source=(root/file).read_text()
            db.execute(source[source.index("CREATE FUNCTION bfit_account."+start_name+"("):source.index(end_marker)])
        db.execute("REVOKE ALL ON FUNCTION bfit_account.qa_canonical_nine(jsonb),bfit_account.qa_weekend_delta(text,text,bigint),bfit_account.qa_delta_fingerprint(jsonb),bfit_account.qa_recover_history(uuid,bigint) FROM PUBLIC,anon,authenticated,service_role")
        db.execute("GRANT EXECUTE ON FUNCTION bfit_account.qa_canonical_nine(jsonb),bfit_account.qa_weekend_delta(text,text,bigint),bfit_account.qa_delta_fingerprint(jsonb),bfit_account.qa_recover_history(uuid,bigint) TO bfit_training_writer,bfit_training_reader")
        db.execute("CREATE SCHEMA extensions");db.execute("CREATE EXTENSION pgcrypto WITH SCHEMA extensions")
        db.execute("GRANT EXECUTE ON FUNCTION bfit_account.admitted_session_subject() TO bfit_training_reader")
        from .qualify_mixed_sql_package_fixture import qualify_package
        qualify_package(db)
        from .advanced_shared_hosted_membership_fixture import qualify_hosted_memberships
        qualify_hosted_memberships(db)
        from .qualify_mixed_legacy_guard_fixture import install_baseline,qualify_full_package,legacy_calls
        from .mixed_legacy_guard_package import package as lifecycle_package
        install_baseline(db)
        from .advanced_shared_first_link_compatibility_fixture import install_first_link,qualify_first_link
        install_first_link(db)
        qualify_full_package(db)
        from .advanced_shared_hosted_package_fixture import qualify_hosted_package
        qualify_hosted_package(db)
        db.execute(lifecycle_package()[0])
        db.execute((root/"candidates/portable_mixed_append_fixture.sql").read_text())
        db.execute((root/"candidates/mixed_inventory_reader_fixture.sql").read_text())
        db.execute((root/"candidates/mixed_history_export_fixture.sql").read_text())
        db.execute((root/"candidates/mixed_restore_review_fixture.sql").read_text())
        from .advanced_shared_deployment_gate_fixture import qualify_reverse
        qualify_reverse(db)
        now=db.execute("SELECT floor(extract(epoch from clock_timestamp())*1000)::bigint").fetchone()[0]
        key=secrets.token_bytes(32);kid="fixture-transition"
        db.execute("INSERT INTO bfit_mixed_key_fixture.keyring(kid,material,issue_from,issue_until,verify_until,purpose) VALUES (%s,%s,%s,%s,%s,'mixed-transition')",(kid,key,now-1000,now+60000,now+120000))
        claims=dict(sub=A,session_id=S,role="authenticated",aud="authenticated",iss="https://plymigufepnnlzgybpuh.supabase.co/auth/v1",is_anonymous=False,iat=now//1000,exp=now//1000+120)
        context=dict(account=X,subject=A,session=S,identityRevision=1,consentRevision=1,consentEpoch=1,issuedAt=now,expiresAt=now+30000,qaSessionVerified=True,writeAuthorized=False,releaseAdmission=False)
        db.execute("SELECT set_config('request.jwt.claim.sub',%s,true),set_config('request.jwt.claims',%s,true)",(A,json.dumps(claims)))
        def head():return db.execute("SELECT revision,generation,digest FROM "+P+".head WHERE account_id=%s",(X,)).fetchone()
        def inventory():
            return dict(account=X,subject=A,head=dict(zip(("revision","generation","digest"),head())),anchors=[dict(zip(("revision","digest","body"),r)) for r in db.execute("SELECT revision,digest,body FROM "+P+".anchor WHERE account_id=%s ORDER BY revision",(X,))],events=[dict(zip(("revision","intent","baseDigest","nextDigest","fingerprint","body"),r)) for r in db.execute("SELECT revision,intent,base_digest,next_digest,fingerprint,body FROM "+P+".event WHERE account_id=%s ORDER BY revision",(X,))])
        def submit(p):
            db.execute("SET LOCAL ROLE authenticated")
            try:return db.execute("SELECT public.bfit_fixture_portable_append(%s,%s,%s)",(p["envelopeRaw"],p["tag"],p["bundleRaw"])).fetchone()[0]
            finally:db.execute("RESET ROLE")
        hold=dict(status="review-required",releaseAdmission=False)
        for has_prefix in (False,True):
            with db.transaction(force_rollback=True):
                d=digest(rows);a=dict(revision=1,digest=d,rows=rows)
                db.execute("DELETE FROM "+P+".event WHERE account_id=%s",(X,))
                db.execute("UPDATE "+P+".anchor SET digest=%s,body=%s WHERE account_id=%s AND revision=1",(d,Jsonb(a),X))
                db.execute("UPDATE "+P+".initial_receipt SET digest=%s,fingerprint=%s WHERE account_id=%s",(d,raw_digest(a),X))
                rev=1
                if has_prefix:
                    # Recreate the exact existing admitted native delta with nine keys.
                    later=[[k,v if k!="bfit-weekend-warrior-v1" else v.replace('"done":false','"done":true')] for k,v in rows]
                    e=native_event(rows,later,2);rev=2;d=digest(later)
                    db.execute("INSERT INTO "+P+".event VALUES (%s,2,%s,%s,%s,%s,%s)",(X,"fixture-legacy-native",e["baseDigest"],e["nextDigest"],fingerprint(e),Jsonb(e)))
                db.execute("UPDATE "+P+".head SET revision=%s,digest=%s WHERE account_id=%s",(rev,d,X))
                before=inventory()
                raw=json.dumps(later if has_prefix else rows,ensure_ascii=False,separators=(",",":"))
                with db.transaction(force_rollback=True):
                    native=legacy_calls(db,rev,d,raw)
                    assert [x["status"] for x in native]==["readback","export-ready","restore-preview","review-required"]
                assert inventory()==before
                data=dict(inventory=before,batchId="fixture-provider-transition",commandsRaw=json.dumps(commands,separators=(",",":")),context=context,kid=kid,now=now,fixtureKey=key.hex())
                signed=json.loads(subprocess.check_output(["node",str(root/"check-portable-signed-transition.fixture.mjs")],input=json.dumps(data),text=True,timeout=30))
                envelope=json.loads(signed["envelopeRaw"])
                def resign(e,purpose="mixed-transition"):
                    raw=json.dumps(e,separators=(",",":"))
                    domain="bfit-qa-portable-mixed-transition-v1" if purpose=="mixed-transition" else "bfit-qa-portable-advanced-append-v1"
                    return dict(signed,envelopeRaw=raw,tag=hmac.new(key,(domain+"\n"+raw).encode(),hashlib.sha256).hexdigest())
                assert submit(dict(signed,tag="0"*64))==hold
                assert submit(resign(dict(envelope,purpose="advanced-append"),"advanced-append"))==hold
                assert submit(resign(dict(envelope,finalDigest="0"*64)))==hold and inventory()==before
                with db.transaction(force_rollback=True):
                    db.execute("UPDATE "+P+".consent SET enabled=false WHERE account_id=%s",(X,))
                    assert submit(signed)==hold
                result=submit(signed)
                assert result==dict(status="fixture-committed",revision=envelope["finalRevision"],digest=envelope["finalDigest"],releaseAdmission=False)
                after=inventory()
                # Old endpoints cannot replay even a legacy prefix once mixed.
                assert legacy_calls(db,rev,d,raw)==[hold]*4
                qualify_first_link(db,raw)
                assert inventory()==after
                from .mixed_privacy_gate_fixture import qualify_restore
                qualify_restore(db, X, A, Y, envelope["finalRevision"], envelope["finalDigest"], lambda:submit(signed), inventory)
                assert after["anchors"]==before["anchors"] and after["events"][:len(before["events"])]==before["events"]
                db.execute("SELECT set_config('bfit.training_subject',%s,true),set_config('bfit.training_account',%s,true)",(A,X));db.execute("SET LOCAL ROLE bfit_training_reader")
                snap,receipts=load(db,account=X,subject=A,scope=scope,fictional=True)
                db.execute("RESET ROLE");db.execute("SELECT set_config('bfit.training_subject','',true),set_config('bfit.training_account','',true)")
                assert snap["digest"]==envelope["finalDigest"] and receipts["fixture-provider-transition"]["firstRevision"]==rev+2
                assert submit(signed)==hold and inventory()==after
                db.execute("SET LOCAL ROLE authenticated")
                try:retrieved=db.execute("SELECT public.bfit_fixture_mixed_inventory(%s,1,1,1)",(X,)).fetchone()[0]
                finally:db.execute("RESET ROLE")
                assert retrieved["status"]=="qa-inventory"
                subprocess.run(["node",str(root/"check-hosted-mixed-receipt.fixture.mjs")],input=json.dumps(dict(inventory=retrieved,signed=signed)),text=True,timeout=30,check=True)
                prior={**retrieved,"head":before["head"],"anchors":before["anchors"],"events":before["events"]}
                subprocess.run(["node",str(root/"check-hosted-mixed-orchestration.fixture.mjs")],input=json.dumps(dict(before=prior,after=retrieved,signed=signed,commands=commands)),text=True,timeout=40,check=True)
        print("PORTABLE_FIRST_TRANSITION_SQL_PASS; nine_key_transport=true; legacy_revision_1_and_2=true; exact_native_preservation=true; separate_purpose=true; rollback=true; synthetic_only=true")
