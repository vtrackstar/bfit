"""Staged SQL fragments; caller must qualify on disposable PG17.
Never change an existing function whose exact body differs from reviewed pin.
No role membership provisioning or live activation.
"""
import hashlib,re
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]/"provider-sandbox"
PINS={
"bfit_admitted_qa_history_increment-applied-20261210071819.sql":"b8f4f3480b8b9684bb78bd539c1c23b6e55a5a4f",
"bfit_admitted_qa_history_export-applied-20261210072245.sql":"a985de2e9843cdc362c8ee2dc3ba718ac0d1f7fe",
"bfit_admitted_qa_restore_review-applied-20261210074824.sql":"93b4d845b6c5e8900dbafab4afe7b42f61ea8a98",
"bfit_admitted_qa_deletion_request-applied-20261210082430.sql":"55caf6ef6e63177ec1927c77945f2dbf12d662df",
"candidates/mixed_operator_erasure_fixture.sql":"0915800655415a7ae0610db78a342ad78496fc11",
}
SPECS={
"append_admitted_qa_history":("bfit_admitted_qa_history_increment-applied-20261210071819.sql","uuid,uuid,bigint,text,bigint,bigint,bigint,text,boolean","bfit_training_writer"),
"read_admitted_qa_history":("bfit_admitted_qa_history_increment-applied-20261210071819.sql","uuid","bfit_training_reader"),
"export_admitted_qa_history":("bfit_admitted_qa_history_export-applied-20261210072245.sql","uuid,bigint,bigint,bigint,boolean","bfit_training_reader"),
"review_admitted_qa_restore":("bfit_admitted_qa_restore_review-applied-20261210074824.sql","uuid,text,bigint,bigint,bigint,bigint,text,uuid,text,text,boolean","bfit_training_reader"),
"control_admitted":("bfit_admitted_qa_deletion_request-applied-20261210082430.sql","uuid,text,bigint,bigint,bigint,boolean","bfit_training_controller"),
}
def source(name):
    b=(ROOT/name).read_bytes()
    if hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()!=PINS[name]:raise ValueError("source pin mismatch")
    return b.decode()
def definition(name):
    file,sig,role=SPECS[name]
    m=re.search(r"CREATE (?:OR REPLACE )?FUNCTION bfit_account\."+name+r"\([\s\S]*?AS (\$\$|\$function\$)([\s\S]*?)\1",source(file))
    if m is None:raise ValueError("function pin")
    return re.sub(r"^CREATE (?:OR REPLACE )?FUNCTION","CREATE OR REPLACE FUNCTION",m.group(0))+";",m.group(2)
def replacement(name):
    old,body=definition(name)
    if name=="control_admitted":
        anchor="p_operation='cancel-qa-deletion' AND life='deletion-review' AND NOT enabled_now THEN"
        update=anchor.replace(" THEN"," AND NOT bfit_account.fixture_erasure_done(p_account) THEN")
    else:
        anchor=" PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);"
        update=anchor+"""
 IF EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE account_id=p_account AND body->>'format'='mixed-history-v1') THEN
  PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
  RETURN hold;
 END IF;"""
    if old.count(anchor)!=1:raise ValueError("guard anchor mismatch")
    return old.replace(anchor,update),body.replace(anchor,update)
def assert_sql(name,body):
    _,sig,owner=SPECS[name]
    if "$bfit_expected$" in body:raise ValueError("delimiter")
    return "DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('bfit_account."+name+"("+sig+")') AND prosrc=$bfit_expected$"+body+"$bfit_expected$ AND pg_get_userbyid(proowner)='"+owner+"' AND prosecdef AND proconfig=ARRAY['search_path=pg_catalog']) THEN RAISE EXCEPTION 'reviewed native baseline mismatch'; END IF; END; $$;"
CANCEL_HELPER="""CREATE FUNCTION bfit_account.fixture_erasure_done(a uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE found_receipt boolean;
BEGIN
 IF a::text IS DISTINCT FROM current_setting('bfit.training_account',true) OR coalesce(current_setting('bfit.erasure_account',true),'')<>'' THEN RETURN true;END IF;
 PERFORM set_config('bfit.erasure_account',a::text,true);
 SELECT EXISTS(SELECT 1 FROM bfit_training_candidate.erasure_receipt WHERE account_id=a) INTO found_receipt;
 PERFORM set_config('bfit.erasure_account','',true);
 RETURN found_receipt;
END;$$;
REVOKE ALL ON FUNCTION bfit_account.fixture_erasure_done(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT CREATE ON SCHEMA bfit_account TO bfit_training_eraser;
ALTER FUNCTION bfit_account.fixture_erasure_done(uuid) OWNER TO bfit_training_eraser;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_training_eraser;
GRANT EXECUTE ON FUNCTION bfit_account.fixture_erasure_done(uuid) TO bfit_training_controller;
"""
def package():
    forward=[assert_sql(n,definition(n)[1]) for n in SPECS]
    forward.extend([source("candidates/mixed_operator_erasure_fixture.sql"),CANCEL_HELPER])
    forward.extend(replacement(n)[0] for n in SPECS)
    # Do not remove cancellation fence after any completed erasure. Keep
    # mixed privacy paths after mixed commit. No CASCADE, no old row edits.
    reverse=["DO $$ BEGIN IF EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE body->>'format'='mixed-history-v1') OR EXISTS(SELECT 1 FROM bfit_training_candidate.erasure_receipt) THEN RAISE EXCEPTION 'retain mixed privacy and erasure fences';END IF;END; $$;"]
    reverse.extend(assert_sql(n,replacement(n)[1]) for n in SPECS)
    reverse.extend(definition(n)[0] for n in SPECS)
    reverse.extend([
        "DROP FUNCTION bfit_account.fixture_erasure_done(uuid);",
        "DROP FUNCTION bfit_mixed_erasure_fixture.erase(uuid,text,bigint,bigint,bigint,boolean);",
        "DROP FUNCTION bfit_mixed_erasure_fixture.reviewed(uuid,text,bigint,bigint,bigint);",
        "DROP TABLE bfit_mixed_erasure_fixture.review;",
        "DROP SCHEMA bfit_mixed_erasure_fixture;",
        "DROP ROLE bfit_fixture_erasure_operator;",
        "DROP ROLE bfit_fixture_erasure_review_owner;",
    ])
    return "\n".join(forward),"\n".join(reverse)
