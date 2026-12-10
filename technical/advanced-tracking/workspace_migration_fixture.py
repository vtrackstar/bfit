"""Copy-only synthetic migration rehearsal. Never a production migration or cutover."""
import hashlib
import json
import os
import sqlite3
import subprocess
import tempfile
from pathlib import Path
from workspace_journal_fixture import ROOT, SOURCES, FORMAT, LIMIT, build_hash, run_bridge
from workout_journal_fixture import encode, ident

PRIOR = '3991f99025c30f37c9a336b43bd9f4387bcffe3a'

def trusted_previous(root):
    root=Path(root).resolve()
    if subprocess.check_output(['git','rev-parse','HEAD'],cwd=root,text=True).strip()!=PRIOR:
        raise ValueError('unapproved previous build')
    for name in SOURCES:
        path=root/name
        expected=subprocess.check_output(['git','show',f'{PRIOR}:technical/advanced-tracking/{name}'],cwd=root)
        if path.read_bytes()!=expected:
            raise ValueError('previous build source differs from pinned commit')
    return root,hashlib.sha256(b'\0'.join(name.encode()+b'\0'+(root/name).read_bytes() for name in SOURCES)).hexdigest()

def old_report(root,scope,history,date):
    raw=encode(dict(scope=scope,history=history,command=None,readDate=date)).encode()
    if len(raw)>LIMIT:raise ValueError('input limit')
    r=subprocess.run(['node',str(root/'durable-workspace-bridge.fixture.mjs')],input=raw,capture_output=True,check=True,timeout=15)
    if len(r.stdout)>LIMIT:raise ValueError('output limit')
    return json.loads(r.stdout)

def equivalent(old,new,scope,version,date):
    if any(not isinstance(x,dict) or x.get('status')!='fixture-workspace-report' or x.get('scope')!=scope or x.get('version')!=version for x in (old,new)):
        return False
    if date is not None:
        if any(not isinstance(x.get('day'),dict) or x['day'].get('date')!=date for x in (old,new)):return False
        # Only the new empty revision-history field is additive for a pre-revision journal.
        new=json.loads(encode(new))
        if new['day'].pop('priorRevisions',None)!=[]:return False
    return encode(old)==encode(new)

def migrate_copy(source,destination,*,previous_root,fictional=False):
    if fictional is not True:raise ValueError('fixture only')
    old_root,old_hash=trusted_previous(previous_root)
    source,destination=Path(source).resolve(),Path(destination).absolute()
    if not source.is_file() or destination.exists() or destination.is_symlink() or not destination.parent.is_dir():
        raise ValueError('existing source and unused destination required')
    target_hash=build_hash()
    with tempfile.TemporaryDirectory(prefix='fixture-migrate-',dir=destination.parent) as tmp:
        candidate=Path(tmp)/'copy.sqlite'
        src=sqlite3.connect(source.as_uri()+'?mode=ro',uri=True)
        db=sqlite3.connect(candidate,isolation_level=None);db.row_factory=sqlite3.Row
        try:
            src.backup(db);src.close()
            db.execute('PRAGMA foreign_keys=ON');db.execute('PRAGMA synchronous=FULL')
            db.execute('BEGIN IMMEDIATE')
            marker=db.execute('SELECT * FROM workspace_format').fetchall()
            if len(marker)!=1 or marker[0]['singleton']!=1 or marker[0]['format']!=FORMAT or marker[0]['build']!=old_hash:
                raise ValueError('unexpected source build')
            if db.execute('PRAGMA integrity_check').fetchone()[0]!='ok' or db.execute('PRAGMA foreign_key_check').fetchone():
                raise ValueError('invalid copied database')
            accounts=db.execute('SELECT * FROM account ORDER BY tenant,subject').fetchall()
            if len(accounts)>8:raise ValueError('fixture account limit')
            compared=0
            for a in accounts:
                if not ident(a['tenant']) or not ident(a['subject']) or a['epoch']<1 or a['version']>100:
                    raise ValueError('fixture account limit')
                rows=db.execute('SELECT * FROM journal WHERE tenant=? AND subject=? ORDER BY version',(a['tenant'],a['subject'])).fetchall()
                history=[json.loads(r['payload']) for r in rows]
                if len(rows)!=a['version'] or any(r['version']!=i+1 or history[i].get('id')!=r['command_id'] or history[i].get('expectedVersion')!=i or history[i].get('epoch')!=1 for i,r in enumerate(rows)):
                    raise ValueError('journal integrity')
                scope=dict(tenant=a['tenant'],subject=a['subject'],epoch=1)
                old=old_report(old_root,scope,history,None)
                new=run_bridge(scope,history)
                if not equivalent(old,new,scope,a['version'],None):raise ValueError('global replay differs')
                compared+=1
                dates={d['date'] for d in old['program']['days']}
                dates.update(c['date'] for c in history if 'date' in c)
                if len(dates)>31:raise ValueError('fixture date limit')
                for date in sorted(dates):
                    if not equivalent(old_report(old_root,scope,history,date),run_bridge(scope,history,read_date=date),scope,a['version'],date):
                        raise ValueError('day replay differs')
                    compared+=1
            if build_hash()!=target_hash:raise ValueError('target build changed')
            # Old tokens must not travel into the candidate. Accounts, fences and journal stay unchanged.
            db.execute('DELETE FROM session_token')
            db.execute('UPDATE workspace_format SET build=? WHERE singleton=1',(target_hash,))
            db.commit()
        except BaseException:
            db.rollback();raise
        finally:
            src.close();db.close()
        # Publish the verified copy only; never replace source or an existing destination.
        os.chmod(candidate,0o600)
        os.link(candidate,destination)
    return {'status':'fixture-copy-qualified','accounts':len(accounts),'reportsCompared':compared,'sourceBuild':old_hash,'targetBuild':target_hash,'cutoverAuthorized':False}
