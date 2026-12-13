"""Fictional continuity tabletop and isolated SQLite backup drill, no live systems."""
from dataclasses import dataclass, replace
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
import sqlite3
import hashlib
import json


@dataclass(frozen=True)
class Evidence:
    incident: str
    contained: bool = False
    authority_verified: bool = False
    backup_verified: bool = False
    balances_reconciled: bool = False
    replay_verified: bool = False
    access_verified: bool = False
    commitments_reviewed: bool = False
    communications_reviewed: bool = False
    recovery_minutes: int | None = None
    data_loss_minutes: int | None = None


REQUIRED = {
    'founder_absence': ('contained','authority_verified','commitments_reviewed','communications_reviewed'),
    'provider_outage': ('contained','authority_verified','backup_verified','replay_verified','access_verified','commitments_reviewed','communications_reviewed'),
    'cash_mismatch': ('contained','authority_verified','balances_reconciled','commitments_reviewed'),
    'access_departure': ('contained','authority_verified','access_verified','commitments_reviewed'),
    'privacy_incident': ('contained','authority_verified','access_verified','communications_reviewed','commitments_reviewed'),
    'corrupt_restore': ('contained','authority_verified','backup_verified','balances_reconciled','replay_verified','access_verified','commitments_reviewed'),
}


def tabletop(e, *, rto, rpo, synthetic=False):
    """Evidence checklist for owner review, not automatic recovery authorization."""
    def hold(reason): return dict(status='hold',reason=reason,auto_action=False,environment='synthetic')
    def valid(x): return type(x) is int and 0<=x<=525600
    if synthetic is not True or not isinstance(e,Evidence) or e.incident not in REQUIRED or not valid(rto) or not valid(rpo) or not rto: return hold('invalid_or_live')
    if any(type(v) is not bool for k,v in vars(e).items() if k not in ('incident','recovery_minutes','data_loss_minutes')): return hold('invalid_evidence')
    missing=[k for k in REQUIRED[e.incident] if getattr(e,k) is not True]
    if e.incident in ('provider_outage','corrupt_restore'):
        if not valid(e.recovery_minutes) or not valid(e.data_loss_minutes): missing.append('unmeasured_recovery')
        else:
            if e.recovery_minutes>rto: missing.append('rto_breach')
            if e.data_loss_minutes>rpo: missing.append('rpo_breach')
    return dict(status='hold' if missing else 'tabletop_ready_for_owner_review',environment='synthetic',auto_action=False,incident=e.incident,missing=missing)


def restore_drill(*, corrupt=False, synthetic=False):
    """Exercise backup, corruption rejection, record identity and scoped read on isolated temp DB.
    This is not a Supabase, cloud or production restore; no measured RTO/RPO claim.
    """
    if synthetic is not True or type(corrupt) is not bool: return dict(status='hold',reason='invalid_or_live',auto_action=False)
    def snapshot(db):
        return tuple(db.execute('SELECT id, tenant, cents FROM receipts ORDER BY id'))
    def digest(rows): return hashlib.sha256(json.dumps(rows,separators=(',',':')).encode()).hexdigest()
    with TemporaryDirectory(prefix='bfit-fictional-') as tmp:
        root=Path(tmp); original=root/'original.db'; backup=root/'backup.db'; restored=root/'restored.db'
        with closing(sqlite3.connect(original)) as db:
            db.execute('CREATE TABLE receipts(id TEXT PRIMARY KEY, tenant TEXT NOT NULL, cents INTEGER NOT NULL)')
            db.executemany('INSERT INTO receipts VALUES (?,?,?)',[('synthetic-1','synthetic-a',3500),('synthetic-2','synthetic-b',19900)])
            db.commit(); expected=snapshot(db)
            with closing(sqlite3.connect(backup)) as b: db.backup(b)
            db.execute('INSERT INTO receipts VALUES (?,?,?)',('synthetic-3','synthetic-a',8000)); db.commit()
        if corrupt: backup.write_bytes(b'not a database')
        try:
            with closing(sqlite3.connect(backup)) as b, closing(sqlite3.connect(restored)) as r:
                if b.execute('PRAGMA integrity_check').fetchone()!=('ok',): raise ValueError('integrity')
                b.backup(r); rows=snapshot(r)
                if digest(rows)!=digest(expected): raise ValueError('identity')
                # Check explicit application query filtering only, not database authorization/RLS.
                scoped=tuple(r.execute('SELECT id FROM receipts WHERE tenant=?',('synthetic-a',)))
                if scoped!=(('synthetic-1',),): raise ValueError('scope')
        except (sqlite3.DatabaseError,ValueError):
            return dict(status='hold_corrupt_or_mismatched_backup',environment='synthetic',auto_action=False)
        return dict(status='isolated_restore_pass',environment='synthetic',auto_action=False,restored_records=len(rows),post_backup_records_not_restored=1,record_digest=digest(rows),production_rto=None,production_rpo=None)
