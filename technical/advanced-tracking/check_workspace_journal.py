"""Real SQLite/Node fixture qualification, no network or live account."""
import tempfile
from pathlib import Path
from workspace_journal_fixture import WorkspaceJournal
from durable_workout_bridge import WorkoutJournal

def run():
    n=0
    def ok(value):
        nonlocal n
        assert value,n
        n+=1
    def reject(fn):
        try:fn()
        except (ValueError,PermissionError):ok(True)
        else:ok(False)
    with tempfile.TemporaryDirectory() as tmp:
        p=Path(tmp)/'workspace.sqlite';now=[100]
        def open_store():return WorkspaceJournal(p,clock=lambda:now[0],fictional=True)
        j=open_store()
        for subject in ('fixture-owner','fixture-other'):
            j.provision('fixture-team',subject,fictional=True)
        a=j.issue('fixture-team','fixture-owner',fictional=True)
        b=j.issue('fixture-team','fixture-other',fictional=True)
        day='2027-09-01';version=0
        def command(kind,**values):
            return dict(id=f'fixture-event-{version+1}',epoch=1,
                        expectedVersion=version,type=kind,**values)
        def append(kind,**values):
            nonlocal version
            c=command(kind,**values)
            ok(j.append(a,c)==dict(status='applied',version=version+1))
            version+=1
            return c
        def report():return open_store().report(a,date=day)
        ok(j.report(a)['version']==0)
        plan=dict(id='fixture-plan',label='Fictional week',mode='cycle',
                  start=day,end='2027-09-07',cycles=[])
        c=append('setup',plan=plan)
        ok(j.append(a,c)==dict(status='replayed',version=1))
        reject(lambda:j.append(a,c|dict(plan=plan|dict(label='Altered'))))
        reject(lambda:j.append(a,dict(id='fixture-stale',epoch=1,expectedVersion=0,type='pause',date=day)))
        append('save-day',date=day,raw='Session 1: Strength\nSquat 1x5 @60 kg total')
        append('review-day',date=day,resolutions=[])
        l=report()['day']['source']['review']['candidate']['sessions'][0]['blocks'][0]['lines'][0]
        row=dict(draftLineId=l['id'],exercise='fixture-squat',role='develop',
                 quality='strength',basis='total',confirmed=True,
                 setup=dict(sourceExercise='squat',equipment='fixture-barbell',
                            target='fixture-quads',setType='working',loadConvention='total-external'))
        append('assign-day',date=day,rows=[row],confirmed=True)
        s=report()['day']['workout']['sessions'][0];l=s['lines'][0]
        target=dict(date=day,sessionId=s['id'],lineId=l['id'],bout=1)
        reject(lambda:j.append(b,command('start',date=day,sessionId=s['id'])))
        append('start',date=day,sessionId=s['id'])
        append('save-result-draft',**target,status='completed',
               values=dict(reps='5',load='60'),correctionId=None)
        r=report();ok(len(r['drafts'])==1 and not r['ledger']['attemptHeads'])
        reject(lambda:j.append(a,command('close',date=day,sessionId=s['id'],completion='completed')))
        append('record',**target,status='completed',values=dict(reps=5,load=60,strength_direct_set=1),correctionId=None)
        first=report()['ledger']['attemptHeads'][0]['id']
        append('benchmark',attemptId=first,conditions='matched',confirmed=True)
        append('recovery',date=day,values=dict(sleep=7.5,fatigue=None,soreness=2))
        append('adjust',**target,reason='extra-set',raw=None,reviewRow=None,confirmed=True)
        ex=next(l for l in report()['day']['workout']['sessions'][0]['lines'] if l.get('extraReason'))
        append('record',date=day,sessionId=s['id'],lineId=ex['id'],bout=1,status='completed',values=dict(reps=5,load=60,strength_direct_set=1),correctionId=None)
        append('close',date=day,sessionId=s['id'],completion='completed')
        r=report();ok(r==report());ok(r['version']==version and not r['drafts'])
        ok(r['day']['workload']['metrics'][0]['extraKnownSubtotal']==1)
        ok(r['performance']['series'][0]['best']==60 and r['recovery'][0]['sleep']==7.5)
        # A transaction abort must not leave an accepted partial update.
        with j.tx() as db:
            db.execute("CREATE TRIGGER fixture_abort BEFORE UPDATE OF version ON account WHEN NEW.subject='fixture-owner' BEGIN SELECT RAISE(ABORT,'fixture abort'); END")
        try:j.append(a,command('pause',date=day))
        except Exception as e:ok('fixture abort' in str(e))
        else:ok(False)
        ok(report()==r)
        with j.tx() as db:db.execute('DROP TRIGGER fixture_abort')
        append('pause',date=day);ok(report()['paused']==[day])
        # Wrong format/build fail closed; do not reset the journal.
        legacy=Path(tmp)/'legacy.sqlite'
        WorkoutJournal(legacy,clock=lambda:now[0],fictional=True)
        reject(lambda:WorkspaceJournal(legacy,clock=lambda:now[0],fictional=True))
        with j.tx() as db:db.execute("UPDATE workspace_format SET build='old-build'")
        reject(open_store);reject(lambda:j.report(a))
        with j.tx() as db:db.execute('UPDATE workspace_format SET build=?',(j.build,))
        ok(report()['version']==version)
        now[0]=401;reject(lambda:j.report(a));a=j.issue('fixture-team','fixture-owner',fictional=True)
        ok(report()['version']==version)
        j.revoke('fixture-team','fixture-owner',fence=True,fictional=True)
        reject(lambda:j.report(a));reject(lambda:j.issue('fixture-team','fixture-owner',fictional=True))
        b=j.issue('fixture-team','fixture-other',fictional=True);ok(j.report(b)['version']==0)
    print(f'{n} durable workspace SQLite assertions passed')
if __name__=='__main__':run()
