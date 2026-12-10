import tempfile
from pathlib import Path
from durable_checkpoint_fixture import CheckpointJournal


def run():
    n=0
    def ok(v):
        nonlocal n
        assert v,n
        n+=1
    def reject(f):
        try:f()
        except (PermissionError,ValueError):ok(True)
        else:ok(False)
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(tmp)/'checkpoint.sqlite';now=[100];key=b'x'*32
        def store(k=key):return CheckpointJournal(path,clock=lambda:now[0],checkpoint_key=k,fictional=True)
        j=store();j.provision('fixture-team','fixture-a',fictional=True);j.provision('fixture-team','fixture-b',fictional=True)
        a=j.issue('fixture-team','fixture-a',fictional=True);b=j.issue('fixture-team','fixture-b',fictional=True)
        s=dict(id='fixture-session',plan='fixture-plan',revision=1,date='2027-01-04',order=1,kind='training',lines=[dict(id='fixture-line',order=1,kind='sprint',basis='total',protocol='fixture-hill',bouts=1)])
        def cmd(i,t,**kw):return dict(id=f'fixture-c{i}',expectedVersion=i-1,epoch=1,type=t,**kw)
        attempt=dict(id='fixture-attempt',tenant='fixture-team',subject='fixture-a',plan=s['plan'],revision=1,session=s['id'],line=s['lines'][0]['id'],bout=1,kind='sprint',status='completed',basis='total',protocol='fixture-hill',metrics=[dict(key='distance',value=10,unit='m')],supersedes=None)
        ok(j.report_incremental(a)['replayedCommands']==0)
        j.append(a,cmd(1,'assign',session=s));j.append(a,cmd(2,'start',sessionId=s['id']))
        r=j.report_incremental(a);ok(r['version']==2 and r['replayedCommands']==2);ok(r['report']==j.report(a)['report']);ok(store().report_incremental(a)['replayedCommands']==0)
        j.append(a,cmd(3,'log',attempt=attempt));j.append(a,cmd(4,'close',sessionId=s['id'],completion='completed'))
        r=store().report_incremental(a);ok(r['replayedCommands']==2 and r['version']==4);ok(r['report']==j.report(a)['report']);ok(r['report']['sessions'][0]['completion']=='completed')
        fix=attempt|dict(id='fixture-fix',supersedes=attempt['id'],metrics=[dict(key='distance',value=9,unit='m')]);j.append(a,cmd(5,'correct',attempt=fix))
        r=store().report_incremental(a);ok(r['replayedCommands']==1);ok(r['report']['attemptHeads'][0]['metrics'][0]['value']==9);ok(r['report']['sessions'][0]['completion'] is None);ok(r['report']==j.report(a)['report'])
        ok(j.report_incremental(b)['version']==0);reject(lambda:store(b'y'*32).report_incremental(a))
        with j.tx() as db:db.execute("UPDATE derived_checkpoint SET payload='{}' WHERE subject='fixture-a'")
        reject(lambda:store().report_incremental(a));ok(j.read(a)['version']==5);j.discard_checkpoint(a);ok(store().report_incremental(a)['replayedCommands']==5)
        now[0]=401;reject(lambda:j.report_incremental(a));a=j.issue('fixture-team','fixture-a',fictional=True);ok(store().report_incremental(a)['replayedCommands']==0)
        j.revoke('fixture-team','fixture-a',fence=True,fictional=True);reject(lambda:j.report_incremental(a));reject(lambda:j.discard_checkpoint(a));b=j.issue('fixture-team','fixture-b',fictional=True);ok(j.report_incremental(b)['version']==0)
    print(f'{n} durable checkpoint assertions passed')
if __name__=='__main__':run()
