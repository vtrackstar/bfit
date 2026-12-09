"""Disposable SQLite transaction rehearsal, never a hosted service.
Models atomic recheck and persistent idempotency, not production PostgreSQL locking.
No real identities, training payloads, network or release admission.
"""
import sqlite3
from contextlib import closing
from .hosted_sync_admission_candidate import evaluate

def initialize(path):
    with closing(sqlite3.connect(path)) as db, db:
        db.executescript("""
        CREATE TABLE state(subject TEXT PRIMARY KEY, epoch INTEGER NOT NULL,
          revision INTEGER NOT NULL, safety INTEGER NOT NULL CHECK(safety IN(0,1)),
          enabled INTEGER NOT NULL CHECK(enabled IN(0,1)), lifecycle TEXT NOT NULL);
        CREATE TABLE sessions(sid TEXT PRIMARY KEY, subject TEXT NOT NULL,
          active INTEGER NOT NULL CHECK(active IN(0,1)), expires INTEGER NOT NULL);
        CREATE TABLE receipts(subject TEXT NOT NULL, epoch INTEGER NOT NULL,
          request_id TEXT NOT NULL, digest TEXT NOT NULL, parent INTEGER NOT NULL,
          revision INTEGER NOT NULL, PRIMARY KEY(subject,epoch,request_id));
        """)

def attempt(path,proof,intent,now,*,fictional=False,interrupt=False):
    def result(status,**extra):
        return dict(status=status,liveWriteAuthorized=False,releaseAdmission=False,**extra)
    if fictional is not True:return result("review-required")
    try:
        with closing(sqlite3.connect(path,timeout=2,isolation_level=None)) as db:
            db.execute("BEGIN IMMEDIATE")
            try:
                subject=proof["sub"];sid=proof["session_id"]
                row=db.execute("SELECT epoch,revision,safety,enabled,lifecycle FROM state WHERE subject=?",(subject,)).fetchone()
                s=db.execute("SELECT subject,active,expires FROM sessions WHERE sid=?",(sid,)).fetchone()
                if row is None or s is None:return result("review-required")
                epoch,revision,safety,enabled,lifecycle=row
                account=dict(subject=subject,epoch=epoch,enabled=bool(enabled),role="client",lifecycle=lifecycle)
                session=dict(subject=s[0],sessionId=sid,active=bool(s[1]),checkedAt=now,expires=s[2])
                head=dict(subject=subject,epoch=epoch,revision=revision,safetyHold=bool(safety))
                # A replay still needs current authorization. Only an exact stored
                # receipt may substitute its original parent for the current head.
                prior=db.execute("SELECT digest,parent,revision FROM receipts WHERE subject=? AND epoch=? AND request_id=?",(subject,epoch,intent["requestId"])).fetchone()
                if prior:
                    if prior[:2]!=(intent["payloadDigest"],intent["expectedRevision"]):return result("review-required")
                    head["revision"]=prior[1]
                gate=evaluate(proof,session,account,intent,head,now,fictional=True)
                if gate["status"]!="fictional-admission-reviewed":return result("review-required")
                if prior:
                    db.commit()
                    return result("fixture-replay-noop",revision=prior[2])
                changed=db.execute("UPDATE state SET revision=revision+1 WHERE subject=? AND epoch=? AND revision=?",(subject,epoch,revision)).rowcount
                if changed!=1:return result("review-required")
                db.execute("INSERT INTO receipts VALUES(?,?,?,?,?,?)",(subject,epoch,intent["requestId"],intent["payloadDigest"],revision,revision+1))
                if interrupt:raise RuntimeError("fictional interruption")
                db.commit()
                return result("fixture-committed",revision=revision+1)
            finally:
                if db.in_transaction:db.rollback()
    except (Exception,):return result("review-required")
