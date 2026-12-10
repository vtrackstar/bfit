"""Qualify migration from exact prior commit, using real SQLite and Node replay."""
import json
import sqlite3
import subprocess
import sys
import tempfile
from pathlib import Path
from workspace_migration_fixture import migrate_copy, trusted_previous, equivalent
from workspace_journal_fixture import WorkspaceJournal, build_hash

def run(previous):
    n=0
    def ok(x):
        nonlocal n
        assert x,n
        n+=1
    def reject(f):
        try:f()
        except (ValueError,PermissionError,sqlite3.Error):ok(True)
        else:ok(False)
    previous,old_hash=trusted_previous(previous)
    with tempfile.TemporaryDirectory() as tmp:
        p=Path(tmp)/'old.sqlite';q=Path(tmp)/'new.sqlite'
        script="""from workspace_journal_fixture import WorkspaceJournal
import json,sys
j=WorkspaceJournal(sys.argv[1],clock=lambda:100,fictional=True)
for s in ('fixture-owner','fixture-fenced','fixture-empty'):j.provision('fixture-team',s,fictional=True)
token=j.issue('fixture-team','fixture-owner',fictional=True)
fenced=j.issue('fixture-team','fixture-fenced',fictional=True)
date='2027-09-01'
def add(token,kind,**kw):
 v=j.read(token)['version'];return j.append(token,dict(id=f'fixture-event-{v+1}',epoch=1,expectedVersion=v,type=kind,**kw))
for t in (token,fenced):
 add(t,'setup',plan=dict(id='fixture-plan',label='Fictional week',mode='cycle',start=date,end='2027-09-07',cycles=[]))
 add(t,'save-day',date=date,raw='Session 1: Strength\\nSquat 2x5 @60 kg total')
 add(t,'review-day',date=date,resolutions=[])
 l=j.report(t,date=date)['day']['source']['review']['candidate']['sessions'][0]['blocks'][0]['lines'][0]
 add(t,'assign-day',date=date,confirmed=True,rows=[dict(draftLineId=l['id'],exercise='fixture-squat',role='develop',quality='strength',basis='total',confirmed=True,setup=dict(sourceExercise='squat',equipment='fixture-barbell',target='fixture-quads',setType='working',loadConvention='total-external'))])
 s=j.report(t,date=date)['day']['workout']['sessions'][0]
 add(t,'start',date=date,sessionId=s['id'])
 add(t,'record',date=date,sessionId=s['id'],lineId=s['lines'][0]['id'],bout=1,status='completed',values=dict(reps=5,load=60,strength_direct_set=1),correctionId=None)
 first=j.report(t,date=date)['ledger']['attemptHeads'][0]['id']
 add(t,'benchmark',attemptId=first,conditions='matched',confirmed=True)
 add(t,'save-result-draft',date=date,sessionId=s['id'],lineId=s['lines'][0]['id'],bout=2,status='completed',values=dict(reps='5',load='61'),correctionId=None)
 add(t,'recovery',date=date,values=dict(sleep=7.5,fatigue=None,soreness=2))
j.revoke('fixture-team','fixture-fenced',fence=True,fictional=True)
print(json.dumps(dict(token=token,report=j.report(token,date=date),commands=j.read(token)['commands'])))
"""
        old=json.loads(subprocess.check_output([sys.executable,'-c',script,str(p)],cwd=previous))
        date='2027-09-01'
        def snapshot(path):
            with sqlite3.connect(path) as db:
                return {t:db.execute(f'SELECT * FROM {t} ORDER BY 1,2').fetchall() for t in ('account','journal','fence','session_token','workspace_format')}
        before=snapshot(p)
        reject(lambda:WorkspaceJournal(p,clock=lambda:100,fictional=True))
        reject(lambda:migrate_copy(p,q,previous_root=previous))
        result=migrate_copy(p,q,previous_root=previous,fictional=True)
        ok(result['status']=='fixture-copy-qualified' and not result['cutoverAuthorized'])
        ok(result['accounts']==3 and result['reportsCompared']==5)
        ok(result['sourceBuild']==old_hash and result['targetBuild']==build_hash() and old_hash!=build_hash())
        ok(snapshot(p)==before)
        after=snapshot(q)
        ok(all(after[t]==before[t] for t in ('account','journal','fence')))
        ok(not after['session_token'])
        j=WorkspaceJournal(q,clock=lambda:100,fictional=True)
        reject(lambda:j.report(old['token'],date=date))
        reject(lambda:j.issue('fixture-team','fixture-fenced',fictional=True))
        token=j.issue('fixture-team','fixture-owner',fictional=True)
        r=j.report(token,date=date)
        ok(equivalent(old['report'],r,r['scope'],r['version'],date))
        ok(r['day']['priorRevisions']==[] and len(r['drafts'])==1)
        ok(j.read(token)['commands']==old['commands'])
        ok(r['performance']['series'][0]['best']==60)
        ok(j.append(token,old['commands'][-1])==dict(status='replayed',version=r['version']))
        c=dict(id='fixture-new-action',epoch=1,expectedVersion=r['version'],type='pause',date=date)
        ok(j.append(token,c)==dict(status='applied',version=r['version']+1))
        ok(j.report(token,date=date)['paused']==[date])
        ok(snapshot(p)==before)
        reject(lambda:migrate_copy(p,q,previous_root=previous,fictional=True))
        wrong=Path(tmp)/'wrong.sqlite'
        with sqlite3.connect(p) as a,sqlite3.connect(wrong) as b:a.backup(b)
        with sqlite3.connect(wrong) as db:db.execute("UPDATE workspace_format SET build='unknown'")
        rejected=Path(tmp)/'rejected.sqlite'
        reject(lambda:migrate_copy(wrong,rejected,previous_root=previous,fictional=True))
        ok(not rejected.exists())
        bad=json.loads(json.dumps(r));bad['day']['workload']['metrics'][0]['planned']=99
        ok(not equivalent(old['report'],bad,r['scope'],r['version'],date))
        bad=json.loads(json.dumps(r));bad['day']['priorRevisions']=[{'revision':1}]
        ok(not equivalent(old['report'],bad,r['scope'],r['version'],date))
    print(f'{n} migration assertions passed')
if __name__=='__main__':run(sys.argv[1])
