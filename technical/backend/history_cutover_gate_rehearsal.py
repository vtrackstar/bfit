"""CI-only authority selector and rollback boundary rehearsal.
The selector routes only these test calls; real legacy routes never consult it.
A post-cutover write must not be lost by reverting to the old 64-revision store.
"""
import json
from psycopg.types.json import Jsonb
from .store import connect
from .contracts import Hold
from .initial_nine_link_durable import require
from .training_sync_snapshot import digest
from .history_delta_rehearsal import event,apply,checkpoint
from .training_sync_control import require_sync
from .history_migration_rehearsal import lock,guard,source,stored,verify,checksum

def run(t,o,auth,original,payloads,next_rows):
    require((t,o)==("fixture-scale-shared","fixture-scale-a") and len(payloads)==64,"cutover fixture only")
    base=payloads[-1];seal=checksum(original);e=event(base,next_rows,65)
    def read_gate(db):
        row=db.execute("SELECT mode,generation,revision,digest FROM bfit_history_migration.gate WHERE tenant=%s AND owner_id=%s",(t,o)).fetchone()
        require(row is not None,"missing selector");return row
    def checked_base(db):
        out,rows=source(db,t,o,auth,64)
        staged=stored(db,t,o)
        require(checksum(out)==checksum(staged)==seal and rows==payloads and out==staged,"source or stage changed")
        verify(staged,rows)
        return rows[-1]
    def transition(expected,mode,operation,interrupt=False):
        with connect() as db,db.transaction():
            lock(db,t);identity=guard(db,t,o,auth);require_sync(db,t,o)
            g=read_gate(db)
            require(g["generation"]==expected and g["mode"]==mode,"stale selector generation")
            if operation=="freeze":
                require(mode=="legacy","invalid freeze")
                dest="frozen"
            elif operation=="activate":
                require(mode=="frozen","invalid activation")
                require(checked_base(db)==base,"staging verification failed")
                dest="shadow"
            elif operation=="rollback":
                require(mode in ("frozen","shadow"),"invalid rollback")
                require(g["revision"]==64 and g["digest"]==digest(base) and not db.execute("SELECT 1 FROM bfit_history_migration.new_write WHERE tenant=%s AND owner_id=%s",(t,o)).fetchone(),"new writes require forward recovery")
                require(checked_base(db)==base,"rollback base mismatch")
                dest="legacy"
            else:raise Hold("unknown transition")
            changed=db.execute("UPDATE bfit_history_migration.gate SET mode=%s,generation=generation+1 WHERE tenant=%s AND owner_id=%s AND generation=%s AND mode=%s",(dest,t,o,expected,mode))
            require(changed.rowcount==1 and guard(db,t,o,auth)==identity,"selector changed")
            if interrupt:raise Hold("intentional transition interruption")
    def route(expected,*,write=False,who=auth):
        with connect() as db,db.transaction():
            lock(db,t);identity=guard(db,t,o,who)
            g=read_gate(db)
            require(g["generation"]==expected,"stale selector generation")
            require(g["mode"]!="frozen","maintenance fence")
            if write:
                require_sync(db,t,o)
                require(g["mode"]=="shadow","legacy write route not rehearsed")
                require(g["revision"]==64 and g["digest"]==digest(base),"stale destination revision")
                require(apply(base,e,65)==next_rows,"next revision mismatch")
                db.execute("INSERT INTO bfit_history_migration.new_write VALUES (%s,%s,65,%s,%s)",(t,o,Jsonb(e),Jsonb(checkpoint(next_rows,65))))
                updated=db.execute("UPDATE bfit_history_migration.gate SET revision=65,digest=%s WHERE tenant=%s AND owner_id=%s AND generation=%s AND revision=64",(digest(next_rows),t,o,expected))
                require(updated.rowcount==1 and guard(db,t,o,who)==identity,"write selector changed")
                return next_rows
            if g["mode"]=="legacy":
                result=checked_base(db)
            elif g["revision"]==64:
                result=checked_base(db)
            else:
                row=db.execute("SELECT delta,anchor FROM bfit_history_migration.new_write WHERE tenant=%s AND owner_id=%s AND revision=65",(t,o)).fetchone()
                require(g["revision"]==65 and row is not None,"new history unavailable")
                result=apply(checked_base(db),row["delta"],65)
                require(row["anchor"]==checkpoint(result,65),"new checkpoint mismatch")
            require(digest(result)==g["digest"] and guard(db,t,o,who)==identity,"read selector changed")
            return result
    def denied(fn,reason):
        try:fn()
        except Hold as exc:
            require(str(exc)==reason,"unexpected cutover denial: "+str(exc));return
        raise AssertionError("expected denial")
    with connect() as db,db.transaction():
        lock(db,t);guard(db,t,o,auth)
        db.execute("""CREATE TABLE bfit_history_migration.gate (
            tenant text NOT NULL,owner_id text NOT NULL,mode text NOT NULL CHECK(mode IN ('legacy','frozen','shadow')),
            generation integer NOT NULL,revision integer NOT NULL,digest text NOT NULL,
            PRIMARY KEY(tenant,owner_id))""")
        db.execute("""CREATE TABLE bfit_history_migration.new_write (
            tenant text NOT NULL,owner_id text NOT NULL,revision integer NOT NULL,
            delta jsonb NOT NULL,anchor jsonb NOT NULL,PRIMARY KEY(tenant,owner_id,revision),
            FOREIGN KEY(tenant,owner_id) REFERENCES bfit_history_migration.gate)""")
        db.execute("INSERT INTO bfit_history_migration.gate VALUES (%s,%s,'legacy',0,64,%s)",(t,o,digest(base)))
    try:
        require(route(0)==base,"legacy exact read")
        transition(0,"legacy","freeze")
        denied(lambda:route(1),"maintenance fence")
        denied(lambda:route(1,write=True),"maintenance fence")
        denied(lambda:transition(1,"frozen","activate",True),"intentional transition interruption")
        denied(lambda:route(1),"maintenance fence")
        transition(1,"frozen","activate")
        require(route(2)==base,"shadow exact read")
        denied(lambda:route(0),"stale selector generation")
        transition(2,"shadow","rollback")
        require(route(3)==base,"pre-write rollback exact")
        transition(3,"legacy","freeze");transition(4,"frozen","activate")
        denied(lambda:route(2,write=True),"stale selector generation")
        denied(lambda:route(5,who=lambda db:dict(auth(db),subject=o+"-foreign")),"owner session required")
        require(route(5,write=True)==next_rows and route(5)==next_rows,"new revision not durable")
        denied(lambda:route(5,write=True),"stale destination revision")
        denied(lambda:transition(5,"shadow","rollback"),"new writes require forward recovery")
        require(route(5)==next_rows,"rollback denial lost new record")
        with connect() as db,db.transaction():
            lock(db,t);require(checked_base(db)==base,"legacy source changed")
            require(read_gate(db)["revision"]==65,"selector revision lost")
    finally:
        with connect() as db,db.transaction():
            lock(db,t)
            db.execute("DROP TABLE bfit_history_migration.new_write,bfit_history_migration.gate")
    print(json.dumps(dict(audit="combined-cutover-gate-rehearsal",sourceRevision=64,newRevision=65,maintenanceFence=True,interruptedActivationRolledBack=True,staleGenerationDenied=True,preWriteRollbackExact=True,postWriteUnsafeRollbackDenied=True,newRevisionPreserved=True,legacySourceUnchanged=True,foreignOwnerDenied=True,forwardRecoveryImplemented=False,actualRouteSwitch=False,productionMigration=False,releaseAdmission=False)))
