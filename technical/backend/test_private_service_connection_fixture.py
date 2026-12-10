"""Disposable localhost PG17 only. Actual login, no provider credentials."""
import os,secrets,json,hashlib,hmac,unittest
from psycopg import sql
from psycopg.types.json import Jsonb
from psycopg.errors import InsufficientPrivilege
from psycopg.pq import TransactionStatus
from .store import connect
from .contracts import Hold
from .private_service_connection_fixture import LOGIN,connect_private,invoke,check_boundary
from .test_private_session_fence_fixture import ROOT,SCHEMA,OWNER,ENTRY,A,B,S,X,Y
from .test_all_scope_delta_transport_candidate import compact,definition
from .test_hosted_increment_admission_ticket import envelope
from .hosted_increment_admission_ticket import issue
from .nine_family_server_preflight import KEYS,raw_digest
from .increment_nine_durable import ALL_SCOPES

@unittest.skipUnless(os.environ.get("CI")=="true" and os.environ.get("BFIT_SYNTHETIC_DSN"),"local CI only")
class PrivateServiceConnection(unittest.TestCase):
    def test_real_login_transaction_reuse(self):
        password=secrets.token_urlsafe(40);key=secrets.token_bytes(32)
        roles=("anon","authenticated","service_role",OWNER,ENTRY,LOGIN)
        schemas=("extensions","bfit_admission_fixture","bfit_account",SCHEMA)
        rows=[[k,compact({"history":[]})] for k in sorted(KEYS)]
        new=[[k,v] for k,v in rows];new[0][1]=compact({"history":["done"]})
        e=dict(envelope(),subject=A,session=S,account=X,expectedRevision=1,baseDigest=raw_digest(rows),candidateDigest=raw_digest(new),scope=ALL_SCOPES[rows[0][0]])
        t=issue(key,e,1001,review=lambda _:True)
        fresh=dict(e,issuedAt=3000,expiresAt=4000)
        raw=b"bfit-fixture-hosted-retry-readback-v1\x00"+json.dumps(fresh,sort_keys=True,separators=(",",":"),ensure_ascii=True,allow_nan=False).encode("ascii")
        rt=dict(envelope=fresh,tag=hmac.new(key,raw,hashlib.sha256).hexdigest())
        denials=0;setup=False
        with connect() as admin:
            self.assertFalse(admin.execute("SELECT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=ANY(%s)) n",(list(roles),)).fetchone()["n"])
            self.assertFalse(admin.execute("SELECT EXISTS(SELECT 1 FROM pg_namespace WHERE nspname=ANY(%s)) n",(list(schemas),)).fetchone()["n"])
            self.assertFalse(admin.execute("SELECT EXISTS(SELECT 1 FROM pg_extension WHERE extname='pgcrypto') n").fetchone()["n"])
            try:
                with admin.transaction():
                    for role in roles[:3]:admin.execute(sql.SQL("CREATE ROLE {} NOLOGIN NOINHERIT NOBYPASSRLS").format(sql.Identifier(role)))
                    admin.execute("CREATE SCHEMA extensions")
                    admin.execute("CREATE EXTENSION pgcrypto WITH SCHEMA extensions")
                    admin.execute("CREATE SCHEMA bfit_admission_fixture")
                    admin.execute("CREATE SCHEMA bfit_account")
                    for name,source in (("qa_canonical_nine","bfit_admitted_qa_history_first_link-applied-20261210065910.sql"),("qa_delta_fingerprint","bfit_admitted_qa_history_increment-applied-20261210071819.sql")):
                        admin.execute(definition(source,name))
                    for file in ("sql_admission_ticket_fixture.sql","private_session_fence_fixture.sql","all_scope_delta_transport_candidate.sql","private_signed_append_fixture.sql"):
                        admin.execute((ROOT/"candidates"/file).read_text())
                    source=(ROOT/"candidates/sql_admission_ticket_fixture.sql").read_text()
                    admin.execute(source.replace("bfit_admission_fixture.verify_ticket(","bfit_admission_fixture.verify_receipt_ticket(").replace("bfit-fixture-hosted-increment-admission-v1","bfit-fixture-hosted-retry-readback-v1"))
                    admin.execute((ROOT/"candidates/private_receipt_readback_fixture.sql").read_text())
                    admin.execute(sql.SQL("CREATE ROLE {} LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 2 PASSWORD {}").format(sql.Identifier(LOGIN),sql.Literal(password)))
                    for setting,value in (("log_statement","none"),("log_parameter_max_length","0"),("log_parameter_max_length_on_error","0")):
                        admin.execute(sql.SQL("ALTER ROLE {} SET {} TO {}").format(sql.Identifier(LOGIN),sql.Identifier(setting),sql.Literal(value)))
                    admin.execute("GRANT USAGE ON SCHEMA "+SCHEMA+" TO "+LOGIN)
                    admin.execute("GRANT EXECUTE ON FUNCTION "+SCHEMA+".append_fixture(jsonb,uuid,text,bigint,text,bigint,bigint),"+SCHEMA+".receipt_fixture(jsonb,uuid,text,bigint,text,bigint) TO "+LOGIN)
                    admin.execute("INSERT INTO "+SCHEMA+".key_slot VALUES (true,%s,%s)",(key,e["validatorSeal"]))
                    for sub,account in ((A,X),(B,Y)):
                        admin.execute("INSERT INTO "+SCHEMA+".subject_state VALUES (%s,true,false,false,NULL,'authenticated')",(sub,))
                        admin.execute("INSERT INTO "+SCHEMA+".account_state VALUES (%s,%s,'active',3,true,2,3,0,1,%s)",(account,sub,e["baseDigest"]))
                        admin.execute("INSERT INTO "+SCHEMA+".anchor VALUES (%s,%s)",(account,Jsonb(dict(revision=1,digest=e["baseDigest"],rows=rows))))
                    admin.execute("INSERT INTO "+SCHEMA+".session_state VALUES (%s,%s,NULL)",(S,A))
                setup=True
                with connect_private(password) as db:
                    check_boundary(db)
                    hold=dict(status="review-required",releaseAdmission=False)
                    def append(ticket=t,account=X,now=1001,final=1002):
                        return invoke(db,"append",ticket=ticket,account=account,intent=e["intent"],revision=1,payload_or_digest=compact(new),now=now,final_now=final)
                    def receipt(ticket=rt,account=X,now=3001):
                        return invoke(db,"receipt",ticket=ticket,account=account,intent=e["intent"],revision=2,payload_or_digest=e["candidateDigest"],now=now)
                    for v in (append(None),append(account=Y),append(final=2000),receipt(),append(rt,now=3001,final=3002)):
                        self.assertEqual(v,hold);denials+=1
                    self.assertEqual(append()["status"],"fixture-committed")
                    want=dict(status="fixture-replay-noop",revision=2,digest=e["candidateDigest"],releaseAdmission=False)
                    self.assertEqual(receipt(),want);self.assertEqual(receipt(),want)
                    for v in (append(),receipt(account=Y),receipt(now=4000),receipt(t,now=1001)):
                        self.assertEqual(v,hold);denials+=1
                    for statement in ("SELECT material FROM "+SCHEMA+".key_slot","SELECT * FROM "+SCHEMA+".account_state","SELECT "+SCHEMA+".recover(NULL,NULL)","SET ROLE "+OWNER,"SET ROLE "+ENTRY,"SET ROLE bfit_fixture"):
                        with self.assertRaises(InsufficientPrivilege):
                            with db.transaction():db.execute(statement)
                        denials+=1
                        self.assertEqual(db.info.transaction_status,TransactionStatus.IDLE)
                    self.assertEqual(receipt(),want)
                    self.assertEqual(db.execute("SELECT count(*) n FROM pg_prepared_statements").fetchone()["n"],0)
                    self.assertEqual(db.execute("SELECT current_setting('statement_timeout') v").fetchone()["v"],"0")
                self.assertEqual(admin.execute("SELECT count(*) n FROM "+SCHEMA+".event").fetchone()["n"],1)
                self.assertEqual(admin.execute("SELECT revision FROM "+SCHEMA+".account_state WHERE account_id=%s",(Y,)).fetchone()["revision"],1)
            finally:
                if setup:
                    with admin.transaction():
                        admin.execute("DROP SCHEMA "+SCHEMA+" CASCADE")
                        admin.execute("DROP SCHEMA bfit_account CASCADE")
                        admin.execute("DROP SCHEMA bfit_admission_fixture CASCADE")
                        admin.execute("DROP EXTENSION pgcrypto")
                        admin.execute("DROP SCHEMA extensions")
                        for role in reversed(roles):admin.execute(sql.SQL("DROP OWNED BY {}").format(sql.Identifier(role)))
                        for role in reversed(roles):admin.execute(sql.SQL("DROP ROLE {}").format(sql.Identifier(role)))
            self.assertFalse(admin.execute("SELECT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=ANY(%s)) n",(list(roles),)).fetchone()["n"])
        self.assertEqual(denials,15)
        print(json.dumps(dict(audit="private-service-connection-fixture",denials=denials,realRestrictedLogin=True,connectionReused=True,preparedStatements=0,parameterLoggingDisabled=True,duplicateEffects=0,cleanedUp=True,hostedPoolerQualified=False,releaseAdmission=False)))
