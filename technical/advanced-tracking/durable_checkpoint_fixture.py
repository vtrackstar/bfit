"""Disk-backed derived checkpoint for synthetic workout journal reads, not a production cache."""
import hashlib
import hmac
import json
import subprocess
from pathlib import Path
from durable_workout_bridge import WorkoutJournal
from workout_journal_fixture import encode

ROOT=Path(__file__).resolve().parent
BRIDGE=ROOT/'durable-checkpoint-bridge.fixture.mjs'
LIMIT=16*1024*1024

class CheckpointJournal(WorkoutJournal):
    def __init__(self,path,*,clock,checkpoint_key,fictional=False):
        if type(checkpoint_key) is not bytes or len(checkpoint_key)!=32: raise ValueError('fixture key required')
        self.key=checkpoint_key
        self.build=hashlib.sha256(b'\0'.join((ROOT/n).read_bytes() for n in ('attempt-contract.mjs','workout-ledger.fixture.mjs',BRIDGE.name))).hexdigest()
        super().__init__(path,clock=clock,fictional=fictional)
        with self.tx() as db:
            db.execute('CREATE TABLE IF NOT EXISTS derived_checkpoint(tenant TEXT NOT NULL, subject TEXT NOT NULL, epoch INTEGER NOT NULL, version INTEGER NOT NULL, payload TEXT NOT NULL, mac TEXT NOT NULL, PRIMARY KEY(tenant,subject), FOREIGN KEY(tenant,subject) REFERENCES account(tenant,subject))')

    def _mac(self,scope,version,payload):
        return hmac.new(self.key,encode([self.build,scope,version,payload]).encode(),hashlib.sha256).hexdigest()

    def _run(self,scope,state,tail,target):
        raw=encode(dict(scope=scope,state=state,tail=tail,target=target)).encode()
        if len(raw)>LIMIT: raise ValueError('fixture size limit')
        try:
            r=subprocess.run(['node',str(BRIDGE)],input=raw,capture_output=True,check=True,timeout=10)
            if len(r.stdout)>LIMIT: raise ValueError('fixture size limit')
            out=json.loads(r.stdout)
            if out.get('status')!='fixture-recovered' or out['state']['version']!=target: raise ValueError('recovery held')
            return out
        except (OSError,subprocess.SubprocessError,KeyError,TypeError,ValueError) as e: raise ValueError('checkpoint recovery failed') from e

    def report_incremental(self,token):
        with self.tx() as db:
            a=self._resolve(db,token)
            scope={k:a[k] for k in ('tenant','subject','epoch')};key=(a['tenant'],a['subject']);target=a['version']
            old=db.execute('SELECT * FROM derived_checkpoint WHERE tenant=? AND subject=?',key).fetchone()
            state=None;version=0;replayed=0
            if old:
                version=old['version'];payload=old['payload']
                if old['epoch']!=a['epoch'] or not 0<version<=target or len(payload.encode())>LIMIT or not hmac.compare_digest(old['mac'],self._mac(scope,version,payload)): raise ValueError('checkpoint review required')
                state=json.loads(payload)
                anchor=db.execute('SELECT command_id,payload FROM journal WHERE tenant=? AND subject=? AND version=?',(*key,version)).fetchone()
                if not anchor or state['version']!=version or len(state['receipts'])!=version or state['receipts'][-1]['id']!=anchor['command_id'] or encode(state['receipts'][-1]['command'])!=anchor['payload']: raise ValueError('anchor mismatch')
            while version<target:
                rows=db.execute('SELECT version,command_id,payload FROM journal WHERE tenant=? AND subject=? AND version>? AND version<=? ORDER BY version LIMIT 200',(*key,version,target)).fetchall()
                if not rows or any(r['version']!=version+i+1 for i,r in enumerate(rows)): raise ValueError('journal gap')
                tail=[json.loads(r['payload']) for r in rows]
                if any(c['id']!=r['command_id'] for c,r in zip(tail,rows)): raise ValueError('receipt mismatch')
                version+=len(tail);replayed+=len(tail);out=self._run(scope,state,tail,version);state=out['state']
            if replayed==0: out=self._run(scope,state,[],target);state=out['state']
            if target:
                payload=encode(state)
                if len(payload.encode())>LIMIT: raise ValueError('fixture size limit')
                db.execute('INSERT INTO derived_checkpoint VALUES(?,?,?,?,?,?) ON CONFLICT(tenant,subject) DO UPDATE SET epoch=excluded.epoch,version=excluded.version,payload=excluded.payload,mac=excluded.mac',(*key,a['epoch'],target,payload,self._mac(scope,target,payload)))
            return dict(version=target,replayedCommands=replayed,report=out['report'])

    def discard_checkpoint(self,token):
        with self.tx() as db:
            a=self._resolve(db,token)
            db.execute('DELETE FROM derived_checkpoint WHERE tenant=? AND subject=?',(a['tenant'],a['subject']))
