"""Disposable PostgreSQL backup/restore rehearsal of sync metadata only.
Never touches Supabase, real accounts, credentials or workout payloads.
"""
import os
import re
import subprocess
import unittest

SOURCE="bfit_sync_test"
RESTORED="bfit_sync_restore"
FAILED="bfit_sync_failed_restore"
A="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
S="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
R="cccccccc-cccc-4ccc-8ccc-cccccccccccc"
T="dddddddd-dddd-4ddd-8ddd-dddddddddddd"

def run(*args,data=None,check=True):
    container=os.environ.get("BFIT_SYNC_POSTGRES_CONTAINER","")
    if os.environ.get("CI")!="true" or os.environ.get("BFIT_DISPOSABLE_SYNC_DB")!="1" or not re.fullmatch("[a-f0-9]{12,64}",container):
        raise RuntimeError("Disposable CI service only")
    return subprocess.run(["docker","exec","-i",container,*args],input=data,capture_output=True,check=check,timeout=60)

def sql(db,query):
    if db not in (SOURCE,RESTORED,FAILED,"postgres"):raise ValueError("Unexpected fixture database")
    return run("psql","-X","-qAt","-v","ON_ERROR_STOP=1","-U","bfit_fixture","-d",db,"-c",query).stdout.decode().strip()

def attempt(db,request=R,parent=9):
    return sql(db,f"SELECT bfit_sync_fixture.attempt('{A}','{S}',3,'{request}','{'a'*64}',{parent},1700000000,1700000060,true);")

def fingerprint(db):
    return sql(db,"""
      SELECT jsonb_build_object(
        'accounts',(SELECT jsonb_agg(to_jsonb(a) ORDER BY subject) FROM bfit_sync_fixture.account a),
        'sessions',(SELECT jsonb_agg(to_jsonb(s) ORDER BY sid) FROM bfit_sync_fixture.session s),
        'receipts',(SELECT jsonb_agg(to_jsonb(r) ORDER BY subject,epoch,request_id) FROM bfit_sync_fixture.receipt r),
        'schemaACL',(SELECT jsonb_agg(to_jsonb(a) ORDER BY a.grantor,a.grantee,a.privilege_type,a.is_grantable) FROM pg_namespace n CROSS JOIN LATERAL aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a WHERE n.nspname='bfit_sync_fixture'),
        'functionACL',(SELECT jsonb_agg(to_jsonb(a) ORDER BY a.grantor,a.grantee,a.privilege_type,a.is_grantable) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE n.nspname='bfit_sync_fixture' AND p.proname='attempt'),
        'tableACL',(SELECT jsonb_agg(jsonb_build_array(c.relname,to_jsonb(a)) ORDER BY c.relname,a.grantor,a.grantee,a.privilege_type,a.is_grantable) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a WHERE n.nspname='bfit_sync_fixture' AND c.relkind='r')
      )::text;
    """)

class BackupRestoreTest(unittest.TestCase):
    def test_restore_replay_and_rollback(self):
        sql(SOURCE,f"TRUNCATE bfit_sync_fixture.receipt,bfit_sync_fixture.session,bfit_sync_fixture.account; INSERT INTO bfit_sync_fixture.account VALUES('{A}',3,9,true,'active',false); INSERT INTO bfit_sync_fixture.session VALUES('{S}','{A}',true,1700000300);")
        self.assertEqual(attempt(SOURCE),"fixture-committed")
        self.assertEqual(attempt(SOURCE,T,10),"fixture-committed")
        sql(SOURCE,"UPDATE bfit_sync_fixture.session SET active=false;")
        before=fingerprint(SOURCE)
        backup=run("pg_dump","-U","bfit_fixture","-d",SOURCE,"--format=custom","--schema=bfit_sync_fixture").stdout
        self.assertGreater(len(backup),100)
        self.assertLess(len(backup),2_000_000)
        self.assertTrue(backup.startswith(b"PGDMP"))
        for db in (RESTORED,FAILED):
            sql("postgres","CREATE DATABASE "+db+";")
            self.addCleanup(sql,"postgres","DROP DATABASE "+db+";")
        restore=run("pg_restore","-U","bfit_fixture","-d",RESTORED,"--exit-on-error","--single-transaction",data=backup)
        self.assertEqual(restore.returncode,0)
        self.assertEqual(fingerprint(RESTORED),before)
        self.assertEqual(sql(RESTORED,"SELECT count(*) FROM pg_namespace n CROSS JOIN LATERAL aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a WHERE n.nspname='bfit_sync_fixture' AND a.grantee=0;"),"0")
        self.assertEqual(sql(RESTORED,"SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE n.nspname='bfit_sync_fixture' AND a.grantee=0;"),"0")
        self.assertEqual(sql(RESTORED,"SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a WHERE n.nspname='bfit_sync_fixture' AND c.relkind='r' AND a.grantee=0;"),"0")
        self.assertEqual(attempt(RESTORED),"review-required")
        sql(RESTORED,"UPDATE bfit_sync_fixture.session SET active=true;")
        self.assertEqual(attempt(RESTORED),"fixture-replay-noop")
        self.assertEqual(attempt(RESTORED,T,10),"fixture-replay-noop")
        self.assertEqual(sql(RESTORED,"SELECT revision FROM bfit_sync_fixture.account;"),"11")
        self.assertEqual(sql(RESTORED,"SELECT count(*) FROM bfit_sync_fixture.receipt;"),"2")
        self.assertEqual(attempt(RESTORED,"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",11),"fixture-committed")
        self.assertEqual(sql(RESTORED,"SELECT count(*) FROM bfit_sync_fixture.receipt;"),"3")
        # Deliberately fail after schema creation in a restore transaction.
        # A pre-existing conflicting table forces the archived table creation to fail.
        sql(FAILED,"CREATE SCHEMA bfit_sync_fixture; CREATE TABLE bfit_sync_fixture.account (sentinel text); INSERT INTO bfit_sync_fixture.account VALUES ('untouched');")
        bad=run("pg_restore","-U","bfit_fixture","-d",FAILED,"--exit-on-error","--single-transaction",data=backup,check=False)
        self.assertNotEqual(bad.returncode,0)
        self.assertEqual(sql(FAILED,"SELECT sentinel FROM bfit_sync_fixture.account;"),"untouched")
        self.assertEqual(sql(FAILED,"SELECT count(*) FROM pg_tables WHERE schemaname='bfit_sync_fixture';"),"1")
        self.assertEqual(fingerprint(SOURCE),before)
        print("Exact sync metadata recovery, revoked session retention, receipt replay and source isolation verified. No live backup or workout payload recovery tested.")

if __name__=="__main__":unittest.main()
