"""CI-only database-tool rehearsal for existing fictional history shadow.
Uses pg_dump/pg_restore logical database format, not a physical disk backup.
No hosted provider, customer payloads, production restore or active authority.
"""
import os, subprocess, hashlib, re
from urllib.parse import urlsplit, urlunsplit
from . import history_shadow_rehearsal as shadow
from .history_chain_integrity_rehearsal import inventory, archive_bytes
from .initial_nine_link_durable import require
from .store import connect

def run(t,o,auth,expected,dsn):
    shadow.ci_only()
    u=urlsplit(dsn)
    require(u.scheme in ("postgresql","postgres") and u.hostname in ("localhost","127.0.0.1") and u.path=="/bfit_synthetic" and not u.query and not u.fragment,"disposable database only")
    require(u.username=="bfit_fixture" and u.password=="local_fixture_only","fixture credentials only")
    target=urlunsplit((u.scheme,u.netloc,"/bfit_history_backup_rehearsal","",""))
    admin=urlunsplit((u.scheme,u.netloc,"/postgres","",""))
    container=os.environ.get("BFIT_HISTORY_BACKUP_CONTAINER","")
    require(re.fullmatch("[a-f0-9]{12,64}",container) is not None,"disposable database service required")
    def command(tool,*args,data=None):
        # Use database-matched client binaries from the existing CI service.
        return subprocess.run(["docker","exec","-i",container,tool,*args],input=data,capture_output=True,check=True,timeout=90).stdout
    def query(uri,sql):
        name=urlsplit(uri).path[1:]
        require(name in ("postgres","bfit_synthetic","bfit_history_backup_rehearsal"),"fixture database only")
        return command("psql","-X","-qAt","-v","ON_ERROR_STOP=1","-U","bfit_fixture","-d",name,"-c",sql).decode().strip()
    with connect() as db,db.transaction():
        shadow.lock(db,t,o)
        identity=shadow.guard(db,t,o,auth)
        raw=archive_bytes(t,o,**inventory(db,t,o))
        require(hashlib.sha256(raw).hexdigest()==expected,"source seal")
        require(shadow.guard(db,t,o,auth)==identity,"source session changed")
    # No existing database may be replaced.
    query(admin,"CREATE DATABASE bfit_history_backup_rehearsal")
    try:
        backup=command("pg_dump","-U","bfit_fixture","-d","bfit_synthetic","--format=custom","--schema=bfit_history_shadow")
        require(backup.startswith(b"PGDMP") and 100<len(backup)<=50_000_000,"backup bounds")
        command("pg_restore","-U","bfit_fixture","--exit-on-error","--single-transaction","--dbname=bfit_history_backup_rehearsal",data=backup)
        import psycopg
        from psycopg.rows import dict_row
        with psycopg.connect(target,row_factory=dict_row) as db:
            restored=archive_bytes(t,o,**inventory(db,t,o))
            require(restored==raw,"restored history exact bytes")
            require(hashlib.sha256(restored).hexdigest()==expected,"restored seal")
        with connect() as db,db.transaction():
            shadow.lock(db,t,o)
            require(archive_bytes(t,o,**inventory(db,t,o))==raw,"original source changed")
        return dict(backupBytes=len(backup),exactHistoryRestored=True,sourceUnchanged=True,providerBackup=False,productionRestore=False,releaseAdmission=False)
    finally:
        query(admin,"DROP DATABASE bfit_history_backup_rehearsal")
