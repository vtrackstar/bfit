import tempfile
import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from workout_journal_fixture import Journal

def run():
    n=0
    def ok(v):
        nonlocal n
        assert v,n
        n+=1
    def rejects(f):
        try: f()
        except (PermissionError,ValueError): ok(True)
        else: ok(False)
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(tmp)/'fixture.sqlite'
        now=[100]
        def validator(scope,history,c):
            return set(c)=={'id','expectedVersion','epoch','subject','value'} and c['subject']==scope['subject'] and type(c['value']) is int and c['value']>=0
        def store(validate=validator): return Journal(path,clock=lambda:now[0],validate=validate,fictional=True)
        j=store(); j.provision('fixture-team','fixture-a',fictional=True); j.provision('fixture-team','fixture-b',fictional=True)
        a=j.issue('fixture-team','fixture-a',fictional=True); b=j.issue('fixture-team','fixture-b',fictional=True)
        def cmd(i,v,subject='fixture-a',value=1): return dict(id=f'fixture-c{i}',expectedVersion=v,epoch=1,subject=subject,value=value)
        c=cmd(1,0);ok(j.append(a,c)=={'status':'applied','version':1});ok(store().read(a)['commands']==[c]);ok(store().append(a,c)['status']=='replayed');ok(j.read(a)['version']==1)
        rejects(lambda:j.append(a,{**c,'value':2}));rejects(lambda:j.append(a,cmd(2,0)));rejects(lambda:j.append(b,cmd(2,0)));ok(j.read(b)['version']==0)
        rejects(lambda:j.append(a,cmd(2,1,value=-1)));ok(j.read(a)['version']==1)
        def broken(*_): raise ValueError('injected validation failure')
        rejects(lambda:store(broken).append(a,cmd(2,1)));ok(j.read(a)['version']==1)
        barrier=threading.Barrier(2)
        def race(i):
            barrier.wait()
            try: return store().append(a,cmd(i,1))['status']
            except ValueError: return 'held'
        with ThreadPoolExecutor(2) as pool: outcomes=list(pool.map(race,[2,3]))
        ok(sorted(outcomes)==['applied','held']);ok(j.read(a)['version']==2)
        c4=cmd(4,2);barrier=threading.Barrier(2)
        def same(_):
            barrier.wait();return store().append(a,c4)['status']
        with ThreadPoolExecutor(2) as pool: outcomes=list(pool.map(same,[1,2]))
        ok(sorted(outcomes)==['applied','replayed']);ok(j.read(a)['version']==3)
        now[0]=401;rejects(lambda:j.read(a));a=j.issue('fixture-team','fixture-a',fictional=True);ok(j.read(a)['version']==3)
        rejects(lambda:j.append(a,{**cmd(5,3),'epoch':2}));j.revoke('fixture-team','fixture-a',fence=True,fictional=True)
        rejects(lambda:j.read(a));rejects(lambda:j.append(a,c4));rejects(lambda:j.issue('fixture-team','fixture-a',fictional=True));ok(j.issue('fixture-team','fixture-b',fictional=True)!=b)
        # Test database trigger: even direct synthetic insertion cannot restore a fenced account.
        import sqlite3
        try:
            with j.tx() as db: db.execute('INSERT INTO journal VALUES(?,?,?,?,?)',('fixture-team','fixture-a',4,'fixture-direct','{}'))
        except sqlite3.IntegrityError: ok(True)
        else: ok(False)
    print(f'{n} durable SQLite assertions passed')
if __name__=='__main__':run()
