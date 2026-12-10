"""Synthetic key separation, rotation overlap, expiry and revocation."""
import os,json,secrets,hmac,hashlib,unittest
from psycopg.types.json import Jsonb
from psycopg.errors import InsufficientPrivilege,UniqueViolation
from .store import connect
from .test_private_session_fence_fixture import ROOT
from .test_hosted_increment_admission_ticket import envelope
from .hosted_increment_admission_ticket import issue

SCHEMA="bfit_key_rotation_fixture"
OWNER="bfit_fixture_key_owner"
ENTRY="bfit_fixture_key_entry"

@unittest.skipUnless(os.environ.get("CI")=="true" and os.environ.get("BFIT_SYNTHETIC_DSN"),"isolated CI database required")
class PrivateKeyRotation(unittest.TestCase):
    def test_purpose_rotation_and_revocation(self):
        keys={k:secrets.token_bytes(32) for k in ("fixture-write-old","fixture-write-new","fixture-read-old","fixture-read-new")}
        denials=0
        def wrap(kid,e,purpose="append"):
            if purpose=="append":t=issue(keys[kid],e,e["issuedAt"],review=lambda _:True)
            else:
                raw=b"bfit-fixture-hosted-retry-readback-v1\x00"+json.dumps(e,sort_keys=True,separators=(",",":"),ensure_ascii=True,allow_nan=False).encode("ascii")
                t=dict(envelope=e,tag=hmac.new(keys[kid],raw,hashlib.sha256).hexdigest())
            return dict(kid=kid,ticket=t)
        old=dict(envelope(),issuedAt=1100,expiresAt=1700)
        new=dict(old,issuedAt=1500,expiresAt=2100)
        w0=wrap("fixture-write-old",old);w1=wrap("fixture-write-new",new)
        r0=wrap("fixture-read-old",old,"receipt");r1=wrap("fixture-read-new",new,"receipt")
        with connect() as db,db.transaction(force_rollback=True):
            db.execute("SET LOCAL statement_timeout='10s'")
            for role in ("anon","authenticated","service_role"):db.execute("CREATE ROLE "+role+" NOLOGIN NOINHERIT NOBYPASSRLS")
            db.execute("CREATE SCHEMA extensions")
            db.execute("CREATE EXTENSION pgcrypto WITH SCHEMA extensions")
            db.execute("CREATE SCHEMA bfit_admission_fixture")
            source=(ROOT/"candidates/sql_admission_ticket_fixture.sql").read_text()
            db.execute(source)
            self.assertEqual(source.count("bfit_admission_fixture.verify_ticket("),2)
            self.assertEqual(source.count("bfit-fixture-hosted-increment-admission-v1"),1)
            db.execute(source.replace("bfit_admission_fixture.verify_ticket(","bfit_admission_fixture.verify_receipt_ticket(").replace("bfit-fixture-hosted-increment-admission-v1","bfit-fixture-hosted-retry-readback-v1"))
            db.execute((ROOT/"candidates/private_key_rotation_fixture.sql").read_text())
            for kid,key in keys.items():
                purpose="append" if "write" in kid else "receipt"
                times=(1000,1500,1800) if "old" in kid else (1500,2200,2400)
                db.execute("INSERT INTO "+SCHEMA+".keyring VALUES (%s,%s,%s,%s,%s,%s,%s,false)",(kid,purpose,key,old["validatorSeal"],*times))
            def check(p,t,e,now):
                db.execute("SET LOCAL ROLE "+ENTRY)
                try:return db.execute("SELECT "+SCHEMA+".check_key(%s,%s,%s,%s) ok",(p,Jsonb(t),Jsonb(e),now)).fetchone()["ok"]
                finally:db.execute("RESET ROLE")
            def deny(p,t,e,now):
                nonlocal denials
                self.assertFalse(check(p,t,e,now));denials+=1
            for purpose,a,b in (("append",w0,w1),("receipt",r0,r1)):
                self.assertTrue(check(purpose,a,old,1100))
                self.assertTrue(check(purpose,a,old,1500))
                self.assertTrue(check(purpose,b,new,1500))
                self.assertTrue(check(purpose,b,new,1800))
                deny(purpose,a,old,1700)
                deny(purpose,a,old,1800)
                deny(purpose,b,new,1499)
                deny(purpose,b,new,2100)
                deny(purpose,dict(a,kid=b["kid"]),old,1500)
                deny(purpose,dict(a,kid="fixture-unknown"),old,1500)
                deny(purpose,dict(a,extra=True),old,1500)
                deny(purpose,dict(a,ticket=dict(a["ticket"],tag="0"*64)),old,1500)
                deny(purpose,a,dict(old,epoch=4),1500)
                wrong=wrap(a["kid"],dict(old,issuedAt=1500,expiresAt=1600),purpose)
                deny(purpose,wrong,wrong["ticket"]["envelope"],1500)
                over=wrap(a["kid"],dict(old,expiresAt=1801),purpose)
                deny(purpose,over,over["ticket"]["envelope"],1500)
                early=wrap(b["kid"],dict(new,issuedAt=1499),purpose)
                deny(purpose,early,early["ticket"]["envelope"],1500)
                wrong_seal=wrap(a["kid"],dict(old,validatorSeal="0"*64),purpose)
                deny(purpose,wrong_seal,wrong_seal["ticket"]["envelope"],1500)
                with db.transaction(force_rollback=True):
                    db.execute("UPDATE "+SCHEMA+".keyring SET revoked=true WHERE kid=%s",(a["kid"],))
                    deny(purpose,a,old,1500)
                    self.assertTrue(check(purpose,b,new,1500))
                self.assertTrue(check(purpose,a,old,1500))
            deny("append",r0,old,1500);deny("receipt",w0,old,1500)
            deny("append",wrap("fixture-write-old",old,"receipt"),old,1500)
            deny("receipt",wrap("fixture-read-old",old,"append"),old,1500)
            with self.assertRaises(UniqueViolation):
                with db.transaction():
                    db.execute("INSERT INTO "+SCHEMA+".keyring VALUES ('fixture-reused','receipt',%s,%s,1000,1500,1800,false)",(keys["fixture-write-old"],old["validatorSeal"]))
            denials+=1
            for stmt in ("SELECT material FROM "+SCHEMA+".keyring","UPDATE "+SCHEMA+".keyring SET revoked=false","SELECT bfit_admission_fixture.verify_ticket(NULL,NULL,NULL,NULL)"):
                with self.assertRaises(InsufficientPrivilege):
                    with db.transaction():
                        db.execute("SET LOCAL ROLE "+ENTRY)
                        db.execute(stmt)
                denials+=1
            for role in ("anon","authenticated","service_role"):
                with self.assertRaises(InsufficientPrivilege):
                    with db.transaction():
                        db.execute("SET LOCAL ROLE "+role)
                        db.execute("SELECT "+SCHEMA+".check_key(NULL,NULL,NULL,NULL)")
                denials+=1
            self.assertEqual(denials,39)
        with connect() as db:
            self.assertIsNone(db.execute("SELECT to_regnamespace(%s) n",(SCHEMA,)).fetchone()["n"])
        print(json.dumps(dict(audit="private-key-rotation-fixture",denials=denials,purposes=2,keys=4,overlapVerified=True,revocationVerified=True,materialReuseDenied=True,rollback=True,hostedKeysProvisioned=False,releaseAdmission=False)))
