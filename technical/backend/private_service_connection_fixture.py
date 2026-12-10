"""Actual restricted local login and transaction-reuse qualification only.

No provider DSN, hosted connections, service-role keys, arbitrary SQL or
credentials in results. This is not the Edge Runtime implementation.
"""
import os
import psycopg
from psycopg.conninfo import conninfo_to_dict
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from psycopg.pq import TransactionStatus
from .contracts import require
from .history_shadow_rehearsal import ci_only

LOGIN="bfit_fixture_private_login"
SCHEMA="bfit_private_fence_fixture"

def connect_private(password):
    ci_only()
    base=conninfo_to_dict(os.environ["BFIT_SYNTHETIC_DSN"])
    require(set(base)<={"host","port","dbname","user","password","connect_timeout"} and base.get("host") in ("127.0.0.1","::1") and base.get("dbname")=="bfit_synthetic","local fixture required")
    require(type(password) is str and len(password)>=32,"ephemeral fixture password required")
    return psycopg.connect(host=base["host"],hostaddr=base["host"],port=base.get("port",5432),dbname="bfit_synthetic",user=LOGIN,password=password,sslmode="disable",options="",connect_timeout=5,autocommit=True,prepare_threshold=None,row_factory=dict_row)

def check_boundary(db):
    r=db.execute("""SELECT current_user::text AS role, session_user::text AS login,
      rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls OR rolinherit AS elevated,
      EXISTS(SELECT 1 FROM pg_auth_members m WHERE m.member=r.oid) AS member,
      current_setting('log_statement') AS log_statement,
      current_setting('log_parameter_max_length') AS logged_params,
      current_setting('log_parameter_max_length_on_error') AS error_params
      FROM pg_roles r WHERE rolname=current_user""").fetchone()
    require(r==dict(role=LOGIN,login=LOGIN,elevated=False,member=False,log_statement="none",logged_params="0",error_params="0"),"private login boundary")
    require(db.prepare_threshold is None,"prepared statements disabled")

def invoke(db,operation,*,ticket,account,intent,revision,payload_or_digest,now,final_now=None):
    ci_only()
    require(db.info.dbname=="bfit_synthetic" and db.info.host in ("127.0.0.1","::1") and db.info.user==LOGIN,"private local login required")
    require(db.info.transaction_status==TransactionStatus.IDLE,"idle connection required")
    require(operation in ("append","receipt") and type(payload_or_digest) is str and len(payload_or_digest.encode("utf-8"))<=262144,"bounded fixed operation required")
    with db.transaction():
        db.execute("SET LOCAL search_path=pg_catalog")
        db.execute("SET LOCAL statement_timeout='5s'")
        db.execute("SET LOCAL lock_timeout='2s'")
        db.execute("SET LOCAL idle_in_transaction_session_timeout='5s'")
        db.execute("SET LOCAL log_parameter_max_length_on_error=0")
        check_boundary(db)
        if operation=="append":
            row=db.execute("SELECT "+SCHEMA+".append_fixture(%s,%s,%s,%s,%s,%s,%s) r",(Jsonb(ticket),account,intent,revision,payload_or_digest,now,final_now)).fetchone()
        else:
            require(final_now is None,"receipt cannot mutate")
            row=db.execute("SELECT "+SCHEMA+".receipt_fixture(%s,%s,%s,%s,%s,%s) r",(Jsonb(ticket),account,intent,revision,payload_or_digest,now)).fetchone()
        r=row["r"]
        require(type(r) is dict and r.get("releaseAdmission") is False and ((r.get("status")=="review-required" and set(r)=={"status","releaseAdmission"}) or (r.get("status") in ("fixture-committed","fixture-replay-noop") and set(r)=={"status","revision","digest","releaseAdmission"})),"unexpected private result")
        require(r["status"] in (("fixture-committed","review-required") if operation=="append" else ("fixture-replay-noop","review-required")),"operation mismatch")
    require(db.info.transaction_status==TransactionStatus.IDLE,"transaction not released")
    return r
