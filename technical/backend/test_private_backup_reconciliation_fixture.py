"""Local, rollback-only nine-family restore-copy review qualification."""
import os,json,secrets,hmac,hashlib,unittest
from psycopg.types.json import Jsonb
from psycopg.errors import InsufficientPrivilege
from .store import connect
from .rotated_private_transaction_fixture import install,CLOCK
from .test_private_session_fence_fixture import SCHEMA,ENTRY,A,B,S,X,Y
from .test_all_scope_delta_transport_candidate import compact,definition
from .test_hosted_increment_admission_ticket import envelope
from .hosted_increment_admission_ticket import issue
from .nine_family_server_preflight import KEYS,raw_digest
from .increment_nine_durable import ALL_SCOPES

K="bfit_key_rotation_fixture.keyring"
HOLD=dict(status="review-required",releaseAdmission=False)

@unittest.skipUnless(os.environ.get("CI")=="true" and os.environ.get("BFIT_SYNTHETIC_DSN"),"isolated CI only")
class PrivateBackupReconciliation(unittest.TestCase):
    def test_backup_reconciliation(self):
        keys={p:secrets.token_bytes(32) for p in ("append","receipt","export","restore")}
        rows=[[k,compact({"history":[]})] for k in sorted(KEYS)]
        history=[rows];denials=0;seal=envelope()["validatorSeal"]
        with connect() as db,db.transaction(force_rollback=True):
            db.execute("SET LOCAL statement_timeout='10s'")
            for role in ("anon","authenticated","service_role"):db.execute("CREATE ROLE "+role+" NOLOGIN NOINHERIT NOBYPASSRLS")
            db.execute("CREATE SCHEMA extensions")
            db.execute("CREATE EXTENSION pgcrypto WITH SCHEMA extensions")
            db.execute("CREATE SCHEMA bfit_admission_fixture")
            db.execute("CREATE SCHEMA bfit_account")
            for name,source in (("qa_canonical_nine","bfit_admitted_qa_history_first_link-applied-20261210065910.sql"),("qa_delta_fingerprint","bfit_admitted_qa_history_increment-applied-20261210071819.sql")):
                db.execute(definition(source,name))
            install(db,trusted_clock=True,bind_receipt_authority=True,history_export=True,history_restore=True)
            now=db.execute("SELECT "+CLOCK+" t").fetchone()["t"]
            db.execute("INSERT INTO "+SCHEMA+".validator_state VALUES (true,%s)",(seal,))
            for p,k in keys.items():
                db.execute("INSERT INTO "+K+" VALUES (%s,%s,%s,%s,%s,%s,%s,false)",("fixture-export-"+p,p,k,seal,now-60000,now+120000,now+180000))
            for sub,account in ((A,X),(B,Y)):
                db.execute("INSERT INTO "+SCHEMA+".subject_state VALUES (%s,true,false,false,NULL,'authenticated')",(sub,))
                db.execute("INSERT INTO "+SCHEMA+".account_state VALUES (%s,%s,'active',3,true,2,3,0,1,%s)",(account,sub,raw_digest(rows)))
                db.execute("INSERT INTO "+SCHEMA+".anchor VALUES (%s,%s)",(account,Jsonb(dict(revision=1,digest=raw_digest(rows),rows=rows))))
            db.execute("INSERT INTO "+SCHEMA+".session_state VALUES (%s,%s,NULL),(%s,%s,NULL)",(S,A,B,B))
            base=dict(envelope(),subject=A,session=S,account=X,issuedAt=now-100,expiresAt=now+60000)
            def sign(p,e):
                if p=="append":t=issue(keys[p],e,e["issuedAt"],review=lambda _:True)
                else:
                    domain={"export":"bfit-fixture-history-export-v1","restore":"bfit-fixture-history-restore-v1","receipt":"bfit-fixture-hosted-retry-readback-v1"}[p]
                    raw=domain.encode("ascii")+b"\x00"+json.dumps(e,sort_keys=True,separators=(",",":"),ensure_ascii=True,allow_nan=False).encode("ascii")
                    t=dict(envelope=e,tag=hmac.new(keys[p],raw,hashlib.sha256).hexdigest())
                return dict(kid="fixture-export-"+p,ticket=t)
            def entry(name,args):
                db.execute("SET LOCAL ROLE "+ENTRY)
                try:return db.execute("SELECT "+SCHEMA+"."+name+"("+",".join(["%s"]*len(args))+") r",args).fetchone()["r"]
                finally:db.execute("RESET ROLE")
            for i,(family,_) in enumerate(rows):
                new=[[k,v] for k,v in rows];new[i][1]=compact({"history":["done"]})
                e=dict(base,intent="fixture-export-append-"+str(i),expectedRevision=i+1,baseDigest=raw_digest(rows),candidateDigest=raw_digest(new),scope=ALL_SCOPES[family])
                write=sign("append",e)
                self.assertEqual(entry("append_fixture",(Jsonb(write),X,e["intent"],i+1,compact(new)))["status"],"fixture-committed")
                rows=new;history.append(rows)
            from .test_private_session_fence_fixture import ROOT
            db.execute((ROOT/"candidates/private_history_erasure_fixture.sql").read_text())
            review="f"*64
            eraser="bfit_fixture_erasure_entry";reviewer="bfit_fixture_erasure_review"
            def erase(account=X,digest=review,explicit=True):
                db.execute("SET LOCAL ROLE "+eraser)
                try:return db.execute("SELECT "+SCHEMA+".erase_fixture(%s,%s,%s) r",(account,digest,explicit)).fetchone()["r"]
                finally:db.execute("RESET ROLE")
            def deny(**kw):
                nonlocal denials
                self.assertEqual(erase(**kw),HOLD);denials+=1
            def remaining():
                return db.execute("SELECT count(*) n FROM "+SCHEMA+".event WHERE account_id=%s",(X,)).fetchone()["n"]
            deny();deny(account=Y);deny(explicit=False);deny(digest="bad")
            db.execute("UPDATE "+SCHEMA+".account_state SET lifecycle='deletion-review',consent_enabled=false,identity_revision=4,consent_revision=3,epoch=4 WHERE account_id=%s",(X,))
            deny()
            db.execute("SET LOCAL ROLE "+reviewer)
            db.execute("INSERT INTO "+SCHEMA+".erasure_review VALUES (%s,%s,4,3,4,true,false,%s)",(X,review,now+60000))
            db.execute("RESET ROLE")
            deny(digest="0"*64)
            db.execute("INSERT INTO "+SCHEMA+".restore_review VALUES (%s,%s,%s,%s,false)",(X,"a"*64,Jsonb({"fixture":True}),now+120000))
            for change in ("approved=false","retention_hold=true","identity_revision=3","consent_revision=2","epoch=3","expires_at=0"):
                with db.transaction(force_rollback=True):
                    db.execute("UPDATE "+SCHEMA+".erasure_review SET "+change+" WHERE account_id=%s",(X,));deny()
                self.assertEqual(remaining(),9)
            # Actual expiry after DELETE starts, not an injected client clock.
            db.execute("CREATE SEQUENCE "+SCHEMA+".erase_probe")
            db.execute("GRANT USAGE ON SEQUENCE "+SCHEMA+".erase_probe TO bfit_fixture_session_owner")
            db.execute("CREATE FUNCTION "+SCHEMA+".erase_delay() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$ BEGIN PERFORM nextval('"+SCHEMA+".erase_probe'::regclass); PERFORM pg_sleep(2.5); RETURN OLD; END; $$")
            db.execute("CREATE TRIGGER erase_delay BEFORE DELETE ON "+SCHEMA+".anchor FOR EACH ROW EXECUTE FUNCTION "+SCHEMA+".erase_delay()")
            with db.transaction(force_rollback=True):
                db.execute("UPDATE "+SCHEMA+".erasure_review SET expires_at="+CLOCK+"+2000 WHERE account_id=%s",(X,))
                deny()
                self.assertTrue(db.execute("SELECT is_called FROM "+SCHEMA+".erase_probe").fetchone()["is_called"])
                self.assertEqual(remaining(),9)
                self.assertEqual(db.execute("SELECT count(*) n FROM "+SCHEMA+".restore_review WHERE account_id=%s",(X,)).fetchone()["n"],1)
                self.assertEqual(db.execute("SELECT count(*) n FROM "+SCHEMA+".erasure_receipt").fetchone()["n"],0)
            db.execute("DROP TRIGGER erase_delay ON "+SCHEMA+".anchor")
            for role,statement in [(r,"SELECT "+SCHEMA+".erase_fixture(NULL,NULL,NULL)") for r in ("anon","authenticated","service_role",ENTRY,reviewer)]+[(eraser,"SELECT body FROM "+SCHEMA+".anchor"),(eraser,"UPDATE "+SCHEMA+".erasure_review SET approved=true"),(reviewer,"SELECT body FROM "+SCHEMA+".event")]:
                with self.assertRaises(InsufficientPrivilege):
                    with db.transaction():
                        db.execute("SET LOCAL ROLE "+role);db.execute(statement)
                denials+=1
            result=erase()
            expected=dict(status="fixture-training-erased",counts=dict(restore_review=1,event=9,anchor=1),completeAccountDeletion=False,backupErasureVerified=False,localRecordsChanged=False,releaseAdmission=False)
            self.assertEqual(result,expected)
            self.assertEqual(erase(),dict(expected,status="fixture-erasure-replay-noop"))
            self.assertEqual(remaining(),0)
            self.assertIsNone(db.execute("SELECT "+SCHEMA+".recover(%s,1) r",(X,)).fetchone()["r"])
            self.assertEqual(db.execute("SELECT lifecycle,consent_enabled,generation,revision,digest FROM "+SCHEMA+".account_state WHERE account_id=%s",(X,)).fetchone(),dict(lifecycle="deletion-review",consent_enabled=False,generation=1,revision=0,digest="0"*64))
            self.assertEqual(db.execute("SELECT "+SCHEMA+".recover(%s,1) r",(Y,)).fetchone()["r"],compact(history[0]))
            from .private_backup_reconciliation_fixture import reconcile,canonical,DOMAIN,ROLE
            from .contracts import Hold
            db.execute("CREATE ROLE "+ROLE+" NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS")
            db.execute("GRANT USAGE ON SCHEMA "+SCHEMA+" TO "+ROLE)
            db.execute("GRANT SELECT(account_id,lifecycle,identity_revision,consent_revision,epoch,consent_enabled,generation,revision,digest) ON "+SCHEMA+".account_state TO "+ROLE)
            db.execute("GRANT SELECT ON "+SCHEMA+".erasure_receipt TO "+ROLE)
            for t in ("restore_review","event","anchor"):
                db.execute("GRANT SELECT(account_id) ON "+SCHEMA+"."+t+" TO "+ROLE)
            # Ledger trust originates outside the candidate backup, not from
            # reconstructed database rows. Synthetic independent key only.
            key=secrets.token_bytes(32)
            fence=dict(account=X,identityRevision=4,consentRevision=3,epoch=4)
            n=db.execute("SELECT "+CLOCK+" t").fetchone()["t"]
            ledger=dict(scope="fictional-private-deletion-ledger-v1",generation=7,issuedAt=n-100,expiresAt=n+60000,fences=[fence],erasures=[dict(fence,reviewDigest=review,counts=dict(restore_review=1,event=9,anchor=1))])
            def tag(l):return hmac.new(key,DOMAIN+canonical(l),hashlib.sha256).hexdigest()
            def check(l=ledger,signature=None,minimum=7):
                db.execute("SET LOCAL ROLE "+ROLE)
                try:return reconcile(db,l,tag(l) if signature is None else signature,key=key,minimum_generation=minimum)
                finally:db.execute("RESET ROLE")
            backup_denials=0
            def rejected(**kw):
                nonlocal backup_denials
                with self.assertRaises(Hold):check(**kw)
                backup_denials+=1
            want=dict(status="fixture-backup-reconciled",fences=1,erasures=1,restoreAdmission=False,productionRecoveryVerified=False)
            self.assertEqual(check(),want)
            rejected(minimum=8);rejected(signature="0"*64)
            rejected(l=dict(ledger,issuedAt=n-3000,expiresAt=n-1000))
            rejected(l=dict(ledger,issuedAt=n+30000,expiresAt=n+40000))
            rejected(l=dict(ledger,fences=[],erasures=[]))
            rejected(l=dict(ledger,fences=[fence,fence]))
            rejected(l=dict(ledger,erasures=[dict(ledger["erasures"][0],epoch=3)]))
            rejected(l=dict(ledger,erasures=[dict(ledger["erasures"][0],counts=dict(restore_review=1,event=8,anchor=1))]))
            for statement,args in (
              ("UPDATE "+SCHEMA+".account_state SET lifecycle='active' WHERE account_id=%s",(X,)),
              ("UPDATE "+SCHEMA+".account_state SET consent_enabled=true WHERE account_id=%s",(X,)),
              ("UPDATE "+SCHEMA+".account_state SET generation=0 WHERE account_id=%s",(X,)),
              ("UPDATE "+SCHEMA+".account_state SET digest=repeat('a',64) WHERE account_id=%s",(X,)),
              ("DELETE FROM "+SCHEMA+".erasure_receipt WHERE account_id=%s",(X,)),
              ("INSERT INTO "+SCHEMA+".anchor VALUES (%s,%s)",(X,Jsonb(dict(revision=1,digest=raw_digest(history[0]),rows=history[0])))),
              ("INSERT INTO "+SCHEMA+".restore_review VALUES (%s,%s,%s,%s,false)",(X,"a"*64,Jsonb({"fixture":True}),n+60000))):
                with db.transaction(force_rollback=True):
                    db.execute(statement,args);rejected()
                self.assertEqual(check(),want)
            for stmt in ("SELECT body FROM "+SCHEMA+".anchor","SELECT body FROM "+SCHEMA+".event","UPDATE "+SCHEMA+".account_state SET generation=0","SELECT material FROM "+K):
                with self.assertRaises(InsufficientPrivilege):
                    with db.transaction():
                        db.execute("SET LOCAL ROLE "+ROLE);db.execute(stmt)
                backup_denials+=1
            self.assertEqual(backup_denials,19)
            # Simulate a caller modifying the supplied ledger during the
            # first database clock read. Only the original signed inventory
            # is evidence. A signed omission must remain denied even if
            # the mutable caller fills in the missing records later.
            from copy import deepcopy
            class ChangingInput:
                def __init__(self,source,replacement):
                    self.source=source;self.replacement=replacement;self.changed=False
                @property
                def info(self):return db.info
                def transaction(self):return db.transaction()
                def execute(self,statement,*args,**kwargs):
                    if not self.changed and "clock_timestamp()" in statement:
                        self.changed=True
                        self.source.clear();self.source.update(deepcopy(self.replacement))
                    return db.execute(statement,*args,**kwargs)
            for signed,modified,accepted in [(ledger,dict(ledger,fences=[],erasures=[]),True),(dict(ledger,fences=[],erasures=[]),ledger,False)]:
                source=deepcopy(signed);signature=tag(source)
                proxy=ChangingInput(source,modified)
                db.execute("SET LOCAL ROLE "+ROLE)
                try:
                    if accepted:
                        self.assertEqual(reconcile(proxy,source,signature,key=key,minimum_generation=7),want)
                    else:
                        with self.assertRaises(Hold):reconcile(proxy,source,signature,key=key,minimum_generation=7)
                        backup_denials+=1
                finally:db.execute("RESET ROLE")
                self.assertTrue(proxy.changed)
            self.assertEqual(backup_denials,20)
            print("BFIT_SIGNED_BACKUP_LEDGER_SNAPSHOT_PASS; exact signed bytes retained; mutated omission denied; fictional rollback only")
            self.assertEqual(check(),want)
            self.assertEqual(db.execute("SELECT "+SCHEMA+".recover(%s,1) r",(Y,)).fetchone()["r"],compact(history[0]))
        with connect() as db:self.assertIsNone(db.execute("SELECT to_regnamespace(%s) n",(SCHEMA,)).fetchone()["n"])
        print(json.dumps(dict(audit="private-backup-reconciliation-fixture",denials=backup_denials,independentSignedLedger=True,staleLedgerDenied=True,revivedHistoryDenied=True,tombstoneVerified=True,readOnly=True,rivalPreserved=True,actualProviderBackup=False,restoreAdmission=False,releaseAdmission=False)))
