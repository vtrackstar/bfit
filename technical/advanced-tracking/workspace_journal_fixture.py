"""Dedicated durable workspace journal. Synthetic isolated SQLite only."""
import hashlib
import json
import subprocess
from pathlib import Path
from workout_journal_fixture import Journal, encode

ROOT = Path(__file__).resolve().parent
BRIDGE = ROOT / 'durable-workspace-bridge.fixture.mjs'
LIMIT = 16 * 1024 * 1024
SOURCES = (
    'attempt-contract.mjs', 'workout-ledger.fixture.mjs',
    'workload-projection.fixture.mjs', 'prescription-interpreter.fixture.mjs',
    'multisession-day.fixture.mjs', 'program-authoring.fixture.mjs',
    'reviewed-execution.fixture.mjs', 'benchmark-history.fixture.mjs',
    'reviewed-performance.fixture.mjs', 'durable-workspace-replay.fixture.mjs',
    BRIDGE.name, 'workout_journal_fixture.py', Path(__file__).name,
)
FORMAT = 'fixture-workspace-v1'

def build_hash():
    return hashlib.sha256(b'\0'.join(
        name.encode() + b'\0' + (ROOT / name).read_bytes()
        for name in SOURCES)).hexdigest()

def run_bridge(scope, history, command=None, read_date=None):
    raw = encode(dict(scope=scope, history=history, command=command,
                      readDate=read_date)).encode()
    if len(raw) > LIMIT:
        raise ValueError('workspace input limit')
    try:
        result = subprocess.run(['node', str(BRIDGE)], input=raw,
                                capture_output=True, check=True, timeout=15)
        if len(result.stdout) > LIMIT:
            raise ValueError('workspace output limit')
        reply = json.loads(result.stdout)
        if not isinstance(reply, dict):
            raise ValueError('workspace response')
        return reply
    except (OSError, subprocess.SubprocessError, ValueError) as exc:
        raise ValueError('workspace replay unavailable') from exc

class WorkspaceJournal(Journal):
    def __init__(self, path, *, clock, fictional=False):
        if fictional is not True or not callable(clock):
            raise ValueError('fixture only')
        self.path, self.clock = path, clock
        self.build = build_hash()
        # Refuse legacy/unidentified journal files rather than mixing command domains.
        with self.tx() as db:
            tables = {r['name'] for r in db.execute(
                "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")}
            if not tables:
                db.execute('CREATE TABLE workspace_format (singleton INTEGER PRIMARY KEY CHECK(singleton=1), format TEXT NOT NULL, build TEXT NOT NULL)')
                db.execute('INSERT INTO workspace_format VALUES(1,?,?)', (FORMAT,self.build))
            elif 'workspace_format' not in tables:
                raise ValueError('separate workspace journal required')
            self._format(db)
        super().__init__(path, clock=clock, validate=self._validate,
                         fictional=True)

    def _format(self, db):
        marker = db.execute('SELECT * FROM workspace_format WHERE singleton=1').fetchone()
        if not marker or marker['format'] != FORMAT or marker['build'] != self.build or self.build != build_hash():
            raise ValueError('workspace build migration required')

    def _resolve(self, db, token):
        self._format(db)
        return super()._resolve(db, token)

    def _validate(self, scope, history, command):
        if self.build != build_hash():
            raise ValueError('workspace build changed')
        return run_bridge(scope,history,command) == {
            'status':'fixture-validated', 'version':len(history)+1}

    def report(self, token, *, date=None):
        with self.tx() as db:
            account = self._resolve(db,token)
            scope = {key:account[key] for key in ('tenant','subject','epoch')}
            reply = run_bridge(scope,self._history(db,account),read_date=date)
            if reply.get('status') != 'fixture-workspace-report' or reply.get('version') != account['version'] or reply.get('scope') != scope:
                raise ValueError('workspace reconstruction failed')
            return reply
