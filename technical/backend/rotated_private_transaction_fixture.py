"""Build rotation-aware private functions from the previously qualified fixture
sources using exact anchored substitutions. CI only; no hosted migration.
"""
from .contracts import require
from .history_shadow_rehearsal import ci_only
from .test_private_session_fence_fixture import ROOT,SCHEMA

def replace(source,old,new):
    require(source.count(old)==1,"private rotation source anchor changed")
    return source.replace(old,new)

CLOCK="floor(extract(epoch from clock_timestamp())*1000)::bigint"

def install(db,*,trusted_clock=False,bind_receipt_authority=False,history_export=False,history_restore=False):
    ci_only()
    require(db.info.dbname=="bfit_synthetic" and db.info.host in ("127.0.0.1","::1"),"local fixture required")
    root=ROOT/"candidates"
    verifier=(root/"sql_admission_ticket_fixture.sql").read_text()
    require(verifier.count("bfit_admission_fixture.verify_ticket(")==2 and verifier.count("bfit-fixture-hosted-increment-admission-v1")==1,"verifier source changed")
    db.execute(verifier)
    db.execute(verifier.replace("bfit_admission_fixture.verify_ticket(","bfit_admission_fixture.verify_receipt_ticket(").replace("bfit-fixture-hosted-increment-admission-v1","bfit-fixture-hosted-retry-readback-v1"))
    rotation=(root/"private_key_rotation_fixture.sql").read_text()
    if history_export:
        require(trusted_clock,"export requires database clock")
        import re
        export_verifier=verifier.replace("bfit_admission_fixture.verify_ticket(","bfit_admission_fixture.verify_export_ticket(").replace("bfit-fixture-hosted-increment-admission-v1","bfit-fixture-history-export-v1")
        export_verifier,n=re.subn(r"ARRAY\['restored-conditioning-outside-append-v1'.*?'restored-5k-finalized-session-v1'\]", "ARRAY['fixture-history-export-v1']",export_verifier)
        require(n==1,"export scope anchor changed")
        db.execute(export_verifier)
        require(rotation.count("('append','receipt')")==2,"key purposes changed")
        rotation=rotation.replace("('append','receipt')","('append','receipt','export')")
        rotation=replace(rotation," ELSE\n  IF NOT bfit_admission_fixture.verify_receipt_ticket", " ELSIF p_purpose='export' THEN\n  IF NOT bfit_admission_fixture.verify_export_ticket(k.material,t,p_observed,p_now) THEN RETURN false; END IF;\n ELSE\n  IF NOT bfit_admission_fixture.verify_receipt_ticket")
    if history_restore:
        require(history_export and trusted_clock,"restore requires qualified export and clock")
        restore_verifier=export_verifier.replace("verify_export_ticket","verify_restore_ticket").replace("bfit-fixture-history-export-v1","bfit-fixture-history-restore-v1").replace("fixture-history-export-v1","fixture-history-restore-v1")
        db.execute(restore_verifier)
        require(rotation.count("('append','receipt','export')")==2,"restore purpose anchors changed")
        rotation=rotation.replace("('append','receipt','export')","('append','receipt','export','restore')")
        rotation=replace(rotation," ELSIF p_purpose='export' THEN"," ELSIF p_purpose='restore' THEN\n  IF NOT bfit_admission_fixture.verify_restore_ticket(k.material,t,p_observed,p_now) THEN RETURN false; END IF;\n ELSIF p_purpose='export' THEN")
    db.execute(rotation)
    if history_restore:
        db.execute("GRANT EXECUTE ON FUNCTION bfit_admission_fixture.verify_restore_ticket(bytea,jsonb,jsonb,bigint) TO bfit_fixture_key_owner")
    if history_export:
        db.execute("GRANT EXECUTE ON FUNCTION bfit_admission_fixture.verify_export_ticket(bytea,jsonb,jsonb,bigint) TO bfit_fixture_key_owner")
    session=(root/"private_session_fence_fixture.sql").read_text()
    session=replace(session,"GRANT USAGE ON SCHEMA bfit_admission_fixture,extensions TO bfit_fixture_session_owner;\nGRANT EXECUTE ON FUNCTION bfit_admission_fixture.verify_ticket(bytea,jsonb,jsonb,bigint) TO bfit_fixture_session_owner;","GRANT USAGE ON SCHEMA bfit_key_rotation_fixture TO bfit_fixture_session_owner;\nGRANT EXECUTE ON FUNCTION bfit_key_rotation_fixture.check_key(text,jsonb,jsonb,bigint) TO bfit_fixture_session_owner;")
    session=replace(session,"CREATE TABLE bfit_private_fence_fixture.key_slot(singleton boolean PRIMARY KEY CHECK(singleton), material bytea NOT NULL CHECK(octet_length(material)=32), seal text NOT NULL CHECK(seal ~ '^[0-9a-f]{64}$'));","CREATE TABLE bfit_private_fence_fixture.validator_state(singleton boolean PRIMARY KEY CHECK(singleton), seal text NOT NULL CHECK(seal ~ '^[0-9a-f]{64}$'));")
    session=replace(session,"k bfit_private_fence_fixture.key_slot%ROWTYPE","k bfit_private_fence_fixture.validator_state%ROWTYPE")
    session=replace(session," SELECT * INTO k FROM bfit_private_fence_fixture.key_slot WHERE singleton FOR SHARE;\n IF NOT FOUND OR NOT bfit_admission_fixture.verify_ticket(k.material,p_ticket,p_ticket->'envelope',p_now) THEN RETURN false; END IF;\n e:=p_ticket->'envelope';"," IF NOT bfit_key_rotation_fixture.check_key('append',p_ticket,p_ticket->'ticket'->'envelope',p_now) THEN RETURN false; END IF;\n SELECT * INTO k FROM bfit_private_fence_fixture.validator_state WHERE singleton FOR SHARE;\n IF NOT FOUND THEN RETURN false; END IF;\n e:=p_ticket->'ticket'->'envelope';")
    session=replace(session,"RETURN bfit_admission_fixture.verify_ticket(k.material,p_ticket,observed,p_now);","RETURN bfit_key_rotation_fixture.check_key('append',p_ticket,observed,p_now);")
    session=replace(session,"GRANT EXECUTE ON FUNCTION bfit_private_fence_fixture.check_session(jsonb,uuid,text,bigint,text,text,bigint) TO bfit_fixture_service_entry;","-- Entry may execute only append and receipt, not the internal session fence.")
    if trusted_clock:
        session=replace(session," RETURN bfit_key_rotation_fixture.check_key('append',p_ticket,observed,p_now);"," p_now:="+CLOCK+";\n IF s.not_after IS NOT NULL AND s.not_after<=p_now THEN RETURN false; END IF;\n RETURN bfit_key_rotation_fixture.check_key('append',p_ticket,observed,p_now);")
    db.execute(session)
    db.execute((root/"all_scope_delta_transport_candidate.sql").read_text())
    append=(root/"private_signed_append_fixture.sql").read_text()
    require(append.count("p_ticket->'envelope'")==2,"append ticket anchors changed")
    append=append.replace("p_ticket->'envelope'","p_ticket->'ticket'->'envelope'")
    if trusted_clock:
        append=replace(append,"p_payload text,p_now bigint,p_final_now bigint","p_payload text")
        append=replace(append,"fp text; n integer;","fp text; n integer; p_now bigint; p_final_now bigint;")
        append=replace(append,"BEGIN\n IF p_payload","BEGIN\n p_now:="+CLOCK+";\n IF p_payload")
        append=replace(append," OR p_now IS NULL OR p_final_now IS NULL OR p_final_now<p_now","")
        append=replace(append," IF NOT bfit_private_fence_fixture.check_session(p_ticket,p_account,p_intent,p_revision,next_digest,scope,p_final_now)"," p_final_now:="+CLOCK+";\n IF p_final_now<p_now THEN RAISE EXCEPTION 'fixture rollback' USING ERRCODE='BF001'; END IF;\n IF NOT bfit_private_fence_fixture.check_session(p_ticket,p_account,p_intent,p_revision,next_digest,scope,p_final_now)")
        require(append.count("append_fixture(jsonb,uuid,text,bigint,text,bigint,bigint)")==2,"append grants changed")
        append=append.replace("append_fixture(jsonb,uuid,text,bigint,text,bigint,bigint)","append_fixture(jsonb,uuid,text,bigint,text)")
    if bind_receipt_authority:
        append=replace(append,"fingerprint text NOT NULL, PRIMARY KEY","fingerprint text NOT NULL, subject uuid NOT NULL, identity_revision bigint NOT NULL, consent_revision bigint NOT NULL, consent_epoch bigint NOT NULL, PRIMARY KEY")
        append=replace(append,"INSERT INTO bfit_private_fence_fixture.event VALUES(p_account,p_revision+1,p_intent,d,fp);","INSERT INTO bfit_private_fence_fixture.event VALUES(p_account,p_revision+1,p_intent,d,fp,(p_ticket->'ticket'->'envelope'->>'subject')::uuid,(p_ticket->'ticket'->'envelope'->>'identityRevision')::bigint,(p_ticket->'ticket'->'envelope'->>'consentRevision')::bigint,(p_ticket->'ticket'->'envelope'->>'epoch')::bigint);")
    db.execute(append)
    receipt=(root/"private_receipt_readback_fixture.sql").read_text()
    receipt=replace(receipt,"GRANT EXECUTE ON FUNCTION bfit_admission_fixture.verify_receipt_ticket(bytea,jsonb,jsonb,bigint) TO bfit_fixture_session_owner;","-- Only keyring verifier access is required.")
    receipt=replace(receipt,"k bfit_private_fence_fixture.key_slot%ROWTYPE","k bfit_private_fence_fixture.validator_state%ROWTYPE")
    receipt=replace(receipt," SELECT * INTO k FROM bfit_private_fence_fixture.key_slot WHERE singleton FOR SHARE;\n IF NOT FOUND OR NOT bfit_admission_fixture.verify_receipt_ticket(k.material,p_ticket,p_ticket->'envelope',p_now) THEN RETURN hold; END IF;\n e:=p_ticket->'envelope';"," IF NOT bfit_key_rotation_fixture.check_key('receipt',p_ticket,p_ticket->'ticket'->'envelope',p_now) THEN RETURN hold; END IF;\n SELECT * INTO k FROM bfit_private_fence_fixture.validator_state WHERE singleton FOR SHARE;\n IF NOT FOUND THEN RETURN hold; END IF;\n e:=p_ticket->'ticket'->'envelope';")
    receipt=replace(receipt,"bfit_admission_fixture.verify_receipt_ticket(k.material,p_ticket,observed,p_now)","bfit_key_rotation_fixture.check_key('receipt',p_ticket,observed,p_now)")
    if trusted_clock:
        receipt=replace(receipt,"p_candidate_digest text,p_now bigint","p_candidate_digest text")
        receipt=replace(receipt,"head_raw text;","head_raw text; p_now bigint; started bigint;")
        receipt=replace(receipt,"BEGIN\n IF p_account","BEGIN\n started:="+CLOCK+";p_now:=started;\n IF p_account")
        receipt=replace(receipt," IF NOT bfit_key_rotation_fixture.check_key('receipt',p_ticket,observed,p_now)"," p_now:="+CLOCK+";\n IF p_now<started OR (s.not_after IS NOT NULL AND s.not_after<=p_now) THEN RETURN hold; END IF;\n IF NOT bfit_key_rotation_fixture.check_key('receipt',p_ticket,observed,p_now)")
        require(receipt.count("receipt_fixture(jsonb,uuid,text,bigint,text,bigint)")==2,"receipt grants changed")
        receipt=receipt.replace("receipt_fixture(jsonb,uuid,text,bigint,text,bigint)","receipt_fixture(jsonb,uuid,text,bigint,text)")
    if bind_receipt_authority:
        # A fresh read ticket is not permission to reinterpret an event
        # committed under an earlier consent/identity lifecycle.
        receipt=replace(receipt," IF NOT FOUND OR ev.body->>'nextDigest'"," IF NOT FOUND OR ev.subject IS DISTINCT FROM u.subject OR ev.identity_revision IS DISTINCT FROM a.identity_revision OR ev.consent_revision IS DISTINCT FROM a.consent_revision OR ev.consent_epoch IS DISTINCT FROM a.epoch OR ev.body->>'nextDigest'")
    db.execute(receipt)
    if history_export:
        db.execute((root/"private_history_export_fixture.sql").read_text())
    if history_restore:
        db.execute((root/"private_history_restore_fixture.sql").read_text())
    # No alternate path through the original raw verifier or old key slot.
    require(db.execute("SELECT to_regclass(%s) IS NULL ok",(SCHEMA+".key_slot",)).fetchone()["ok"],"legacy key slot present")
    for role in ("bfit_fixture_session_owner","bfit_fixture_service_entry"):
        require(not db.execute("SELECT has_schema_privilege(%s,'bfit_admission_fixture','USAGE') ok",(role,)).fetchone()["ok"],"raw verifier schema exposed")
    require(not db.execute("SELECT has_function_privilege('bfit_fixture_service_entry',%s,'EXECUTE') ok",(SCHEMA+".check_session(jsonb,uuid,text,bigint,text,text,bigint)",)).fetchone()["ok"],"internal session fence exposed")
