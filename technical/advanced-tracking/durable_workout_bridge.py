"""Internal fixture runner: real workout reducer, SQLite authority, no network or public endpoint."""
import json
import subprocess
from pathlib import Path
from workout_journal_fixture import Journal, encode

BRIDGE=Path(__file__).with_name('durable-ledger-bridge.fixture.mjs')

def run_bridge(scope,history,command):
    raw=encode(dict(scope=scope,history=history,command=command)).encode()
    if len(raw)>16*1024*1024: raise ValueError('bridge input limit')
    try:
        result=subprocess.run(['node',str(BRIDGE)],input=raw,capture_output=True,check=True,timeout=10)
        if len(result.stdout)>16*1024*1024: raise ValueError('bridge output limit')
        reply=json.loads(result.stdout)
        if not isinstance(reply,dict): raise ValueError('bridge response')
        return reply
    except (OSError,subprocess.SubprocessError,ValueError) as e:
        raise ValueError('workout reducer unavailable') from e

def validate(scope,history,command):
    return run_bridge(scope,history,command)=={'status':'fixture-validated','version':len(history)+1}

class WorkoutJournal(Journal):
    def __init__(self,path,*,clock,fictional=False):
        super().__init__(path,clock=clock,validate=validate,fictional=fictional)

    def report(self,token):
        with self.tx() as db:
            account=self._resolve(db,token)
            scope={key:account[key] for key in ('tenant','subject','epoch')}
            result=run_bridge(scope,self._history(db,account),None)
            if result.get('status')!='fixture-report' or result.get('version')!=account['version']:
                raise ValueError('journal reconstruction failed')
            return result
