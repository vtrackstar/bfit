"""Explicit opt-in read-only TLS qualification, not an app connector.
No credentials are provisioned here. Never print connection exceptions.
"""
import os,re,json,hashlib
from pathlib import Path
import psycopg
from psycopg.rows import dict_row
from .contracts import require

PROJECT="plymigufepnnlzgybpuh"
ROLE="bfit_qa_connection_probe"
HOST=re.compile(r"aws-[0-9]+-[a-z]{2}(?:-[a-z0-9]+)+-[0-9]+\.pooler\.supabase\.com\Z")
SETTINGS={"log_statement":"none","log_parameter_max_length":"0","log_parameter_max_length_on_error":"0","log_min_duration_statement":"-1","log_min_duration_sample":"-1","log_transaction_sample_rate":"0","log_duration":"off","pgaudit.log":"none","pgaudit.log_parameter":"off"}

def config(host,cert,cert_digest,password):
    require(type(host) is str and HOST.fullmatch(host) is not None,"exact shared transaction pooler host required")
    require(type(cert_digest) is str and re.fullmatch("[0-9a-f]{64}",cert_digest) is not None,"certificate digest required")
    p=Path(cert)
    require(p.is_file() and not p.is_symlink() and p.stat().st_size<=65536,"pinned CA file required")
    require(hashlib.sha256(p.read_bytes()).hexdigest()==cert_digest,"CA certificate changed")
    require(type(password) is str and 32<=len(password)<=1024,"dedicated credential required")
    return dict(host=host,port=6543,dbname="postgres",user=ROLE+"."+PROJECT,password=password,sslmode="verify-full",sslrootcert=str(p.resolve()),gssencmode="disable",connect_timeout=5,options="",autocommit=True,prepare_threshold=None,row_factory=dict_row)

def inspect(db):
    require(db.prepare_threshold is None,"prepared statements not disabled")
    with db.transaction():
        db.execute("SET TRANSACTION READ ONLY")
        db.execute("SET LOCAL statement_timeout='5s'")
        db.execute("SET LOCAL lock_timeout='2s'")
        db.execute("SET LOCAL idle_in_transaction_session_timeout='5s'")
        db.execute("SET LOCAL search_path=pg_catalog")
        r=db.execute("""SELECT current_user::text AS role,session_user::text AS login,
          rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls OR rolinherit AS elevated,
          EXISTS(SELECT 1 FROM pg_auth_members m WHERE m.member=r.oid) AS member
          FROM pg_roles r WHERE rolname=current_user""").fetchone()
        require(r==dict(role=ROLE,login=ROLE,elevated=False,member=False),"restricted hosted login not verified")
        settings={x["name"]:x["setting"] for x in db.execute("SELECT name,setting FROM pg_settings WHERE name=ANY(%s)",(list(SETTINGS),))}
        require(settings==SETTINGS,"hosted logging gate not met")
        require(db.execute("SELECT current_setting('transaction_read_only')='on' ok").fetchone()["ok"],"read-only guard")
        # No application records retrieved. Catalog permission checks only.
        r=db.execute("""SELECT count(*) FILTER(WHERE has_table_privilege(current_user,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege(current_user,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')) AS table_access,
          count(*) AS tables FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
          WHERE n.nspname IN ('auth','bfit_account','bfit_training_candidate') AND c.relkind IN ('r','p','v','m','f')""").fetchone()
        require(r["tables"]>=11 and r["table_access"]==0,"private table access detected")
        r=db.execute("""SELECT count(*) FILTER(WHERE has_function_privilege(current_user,p.oid,'EXECUTE')) AS executable,count(*) AS total
          FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname LIKE 'bfit_%'""").fetchone()
        require(r["total"]>=11 and r["executable"]==0,"existing BFit RPC reachable")
        require(db.execute("SELECT count(*) n FROM pg_prepared_statements").fetchone()["n"]==0,"prepared statements present")
    return dict(roleVerified=True,loggingVerified=True,privateTablesDenied=True,existingRPCsDenied=True,readOnly=True)

def run():
    require(os.environ.get("CI")=="true" and os.environ.get("BFIT_HOSTED_TLS_PROBE")=="1","explicit isolated qualification required")
    password=os.environ.pop("BFIT_HOSTED_PROBE_PASSWORD","")
    kwargs=config(os.environ["BFIT_HOSTED_POOLER_HOST"],os.environ["BFIT_HOSTED_CA_FILE"],os.environ["BFIT_HOSTED_CA_SHA256"],password)
    with psycopg.connect(**kwargs) as db:
        require(db.info.host==kwargs["host"] and db.info.port==6543 and db.info.dbname=="postgres","connection destination changed")
        require(inspect(db)==inspect(db),"connection reuse changed boundary")
    print(json.dumps(dict(audit="hosted-restricted-tls-probe",tlsVerifyFull=True,restrictedLogin=True,loggingVerified=True,connectionReused=True,readOnly=True,trainingWrites=False,releaseAdmission=False)))

if __name__=="__main__":
    try:run()
    except Exception:raise SystemExit("HOSTED_RESTRICTED_TLS_PROBE_HOLD") from None
