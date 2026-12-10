"""Rollback-only SQL signature verifier adapter, not a hosted writer.
The key stays ephemeral and is supplied only by the trusted fixture harness.
The database must not grant verifier access to client/API roles.
"""
from psycopg.types.json import Jsonb
from pathlib import Path
from .contracts import require
from .history_shadow_rehearsal import ci_only
from .hosted_increment_admission_ticket import verify

SIGNATURE="bfit_admission_fixture.verify_ticket(bytea,jsonb,jsonb,bigint)"
ROOT=Path(__file__).resolve().parents[1]/"provider-sandbox"

def install(db):
    ci_only()
    require(db.info.dbname=="bfit_synthetic" and db.info.host in ("127.0.0.1","::1"),"local database required")
    require(db.execute("SELECT to_regnamespace('bfit_admission_fixture') IS NULL ok").fetchone()["ok"],"fresh fixture schema required")
    db.execute("CREATE SCHEMA extensions")
    db.execute("CREATE EXTENSION pgcrypto WITH SCHEMA extensions")
    db.execute("CREATE SCHEMA bfit_admission_fixture")
    db.execute((ROOT/"candidates/sql_admission_ticket_fixture.sql").read_text())
    db.execute("REVOKE ALL ON SCHEMA bfit_admission_fixture FROM PUBLIC,anon,authenticated,service_role")
    db.execute("GRANT USAGE ON SCHEMA bfit_admission_fixture,extensions TO bfit_training_writer")
    db.execute("GRANT EXECUTE ON FUNCTION "+SIGNATURE+" TO bfit_training_writer")
    for role in ("anon","authenticated","service_role","bfit_account_enroller"):
        row=db.execute("SELECT has_schema_privilege(%s,'bfit_admission_fixture','USAGE') AS schema_access, has_function_privilege(%s,%s,'EXECUTE') AS execute_access",(role,role,SIGNATURE)).fetchone()
        require(not row["schema_access"] and not row["execute_access"],"public verifier permission")
    require(db.execute("SELECT has_function_privilege('bfit_training_writer',%s,'EXECUTE') ok",(SIGNATURE,)).fetchone()["ok"],"restricted verifier unavailable")

def compare(db,key,ticket,observed,now):
    ci_only()
    require(db.info.dbname=="bfit_synthetic" and db.info.host in ("127.0.0.1","::1"),"local database required")
    require(db.execute("SELECT current_user AS role").fetchone()["role"]=="bfit_training_writer","restricted writer required")
    # Both verifiers inspect exactly the context reconstructed by the writer
    # inside the transaction. A mismatch fails closed; never log parameters.
    py=verify(key,ticket,observed,now)
    result=db.execute("SELECT "+SIGNATURE.split("(")[0]+"(%s,%s,%s,%s) ok",(key,Jsonb(ticket),Jsonb(observed),now)).fetchone()["ok"]
    require(type(result) is bool and result==py,"SQL/Python admission disagreement")
    return result
