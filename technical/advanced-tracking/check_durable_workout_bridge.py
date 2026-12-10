import tempfile
import sqlite3
import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from durable_workout_bridge import WorkoutJournal

def run():
    n=0
    def ok(v):
        nonlocal n
        assert v,n
        n+=1
    def rejects(f):
        try: f()
        except (ValueError,PermissionError,sqlite3.IntegrityError): ok(True)
        else: ok(False)
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(tmp)/'workouts.sqlite'; now=[100]
        def store(): return WorkoutJournal(path,clock=lambda:now[0],fictional=True)
        j=store(); j.provision('fixture-team','fixture-a',fictional=True); j.provision('fixture-team','fixture-b',fictional=True)
        a=j.issue('fixture-team','fixture-a',fictional=True); b=j.issue('fixture-team','fixture-b',fictional=True)
        def c(i,v,t,**extra): return dict(id=f'fixture-c{i}',epoch=1,expectedVersion=v,type=t,**extra)
        line=dict(id='fixture-line',order=1,kind='sprint',basis='total',protocol='fixture-hill',bouts=2)
        session=dict(id='fixture-session',plan='fixture-plan',revision=1,date='2027-01-04',order=1,kind='training',lines=[line])
        def attempt(bout,value,**extra):
            return dict(tenant='fixture-team',subject='fixture-a',id=f'fixture-attempt-{bout}',plan=session['plan'],revision=1,session=session['id'],line=line['id'],bout=bout,kind='sprint',status='completed',basis='total',protocol=line['protocol'],metrics=[dict(key='distance',value=value,unit='m')],supersedes=None)|extra
        assign=c(1,0,'assign',session=session);ok(j.append(a,assign)['version']==1);ok(store().report(a)['report']['sessions'][0]['plannedBouts']==2)
        ok(store().append(a,assign)['status']=='replayed');ok(j.report(b)['report']['sessions']==[])
        rejects(lambda:j.append(a,c(2,1,'log',attempt=attempt(1,10))))
        rejects(lambda:j.append(a,c(2,1,'start',sessionId=session['id'],actor='fixture-b')))
        j.append(a,c(2,1,'start',sessionId=session['id']));rejects(lambda:j.append(a,c(3,2,'log',attempt=attempt(1,10,subject='fixture-b'))))
        j.append(a,c(3,2,'log',attempt=attempt(1,10)));ok(store().report(a)['report']['attemptHeads'][0]['metrics'][0]['value']==10)
        rejects(lambda:j.append(a,c(4,3,'close',sessionId=session['id'],completion='completed')))
        rejects(lambda:j.append(a,c(4,3,'log',attempt=attempt(1,10,id='fixture-duplicate'))));ok(j.read(a)['version']==3)
        barrier=threading.Barrier(2)
        def race(args):
            barrier.wait()
            try:return store().append(a,c(args[0],3,'log',attempt=attempt(2,args[1])))['status']
            except ValueError:return 'held'
        with ThreadPoolExecutor(2) as pool: outcomes=list(pool.map(race,[(4,9),(5,8)]))
        ok(sorted(outcomes)==['applied','held']);ok(len(store().report(a)['report']['attemptHeads'])==2)
        close=c(6,4,'close',sessionId=session['id'],completion='completed');j.append(a,close);ok(store().report(a)['report']['sessions'][0]['completion']=='completed')
        correct=c(7,5,'correct',attempt=attempt(2,10,id='fixture-corrected',supersedes='fixture-attempt-2'))
        with j.tx() as db: db.execute("CREATE TRIGGER fail_version BEFORE UPDATE OF version ON account BEGIN SELECT RAISE(ABORT,'injected after journal insert'); END")
        rejects(lambda:j.append(a,correct));ok(store().read(a)['version']==5);ok(store().report(a)['report']['sessions'][0]['completion']=='completed')
        with j.tx() as db: db.execute('DROP TRIGGER fail_version')
        j.append(a,correct);r=store().report(a);ok(r['version']==6);ok(r['report']['sessions'][0]['completion'] is None);ok(sum(x['metrics'][0]['value'] for x in r['report']['attemptHeads'])==20)
        ok(j.append(a,correct)['status']=='replayed');rejects(lambda:j.append(a,{**correct,'attempt':attempt(2,11,id='fixture-corrected',supersedes='fixture-attempt-2')}))
        j.append(a,c(8,6,'close',sessionId=session['id'],completion='completed'));ok(store().report(a)['report']['sessions'][0]['completion']=='completed')
        now[0]=401;rejects(lambda:j.report(a));a=j.issue('fixture-team','fixture-a',fictional=True);ok(store().report(a)['version']==7)
        j.revoke('fixture-team','fixture-a',fence=True,fictional=True);rejects(lambda:j.report(a));rejects(lambda:j.append(a,correct));rejects(lambda:j.issue('fixture-team','fixture-a',fictional=True))
        b=j.issue('fixture-team','fixture-b',fictional=True);ok(j.report(b)['version']==0)
    print(f'{n} full reducer + durable SQLite assertions passed')
if __name__=='__main__':run()
