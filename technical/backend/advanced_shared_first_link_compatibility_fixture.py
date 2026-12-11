"""Local synthetic first-link compatibility only; no hosted transport call."""
import hashlib,re
from pathlib import Path
from .advanced_shared_deployment_gate_fixture import local
from .test_provider_sandbox_schema import A,B,X,Y
P="bfit_training_candidate"
PIN="1b38fd9cd5d185857ad08ecee3e96c32ea54c462"
def install_first_link(db):
    local(db)
    file=Path(__file__).resolve().parents[1]/"provider-sandbox/bfit_admitted_qa_history_first_link-applied-20261210065910.sql"
    b=file.read_bytes()
    assert hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()==PIN
    s=b.decode()
    # The previously qualified native probe transport is represented by one
    # synthetic row; execute its exact reader, not a mocked return value.
    db.execute("CREATE TABLE bfit_account.qa_native_probe(subject uuid,request_id uuid,revision bigint,payload text,digest text,PRIMARY KEY(subject,request_id))")
    for name in ("qa_transport_payload","link_admitted_qa_history"):
        m=re.search(r"CREATE FUNCTION bfit_account\."+name+r"\([\s\S]*?AS \$\$[\s\S]*?\$\$;",s)
        assert m
        db.execute(m.group(0))
    db.execute("REVOKE ALL ON FUNCTION bfit_account.qa_transport_payload(uuid),bfit_account.link_admitted_qa_history(uuid,uuid,bigint,bigint,bigint,boolean) FROM PUBLIC,anon,authenticated,service_role")
    db.execute("GRANT EXECUTE ON FUNCTION bfit_account.qa_transport_payload(uuid),bfit_account.qa_canonical_nine(jsonb),bfit_account.admitted_session_subject() TO bfit_training_linker")
    db.execute("GRANT CREATE ON SCHEMA bfit_account TO bfit_training_linker; ALTER FUNCTION bfit_account.link_admitted_qa_history(uuid,uuid,bigint,bigint,bigint,boolean) OWNER TO bfit_training_linker; REVOKE CREATE ON SCHEMA bfit_account FROM bfit_training_linker")
    db.execute("GRANT EXECUTE ON FUNCTION bfit_account.link_admitted_qa_history(uuid,uuid,bigint,bigint,bigint,boolean) TO authenticated")
def first_link(db,raw):
    local(db)
    db.execute("INSERT INTO bfit_account.qa_native_probe VALUES (%s,%s,1,%s,%s) ON CONFLICT(subject,request_id) DO UPDATE SET payload=excluded.payload,digest=excluded.digest",(A,B,raw,hashlib.sha256(raw.encode()).hexdigest()))
    db.execute("SET LOCAL ROLE authenticated")
    try:return db.execute("SELECT bfit_account.link_admitted_qa_history(%s,%s,1,1,1,true)",(X,B)).fetchone()[0]
    finally:db.execute("RESET ROLE")
def qualify_first_link(db,raw):
    local(db)
    # Existing account with history must hold; never delete a history just
    # to make first link work. Test a fresh account in a rollback savepoint.
    hold=dict(status="review-required",releaseAdmission=False)
    assert first_link(db,raw)==hold
    print("NATIVE_FIRST_LINK_EXISTING_HISTORY_HELD; exact_sql=true; synthetic_only=true")
