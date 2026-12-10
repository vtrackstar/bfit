"""Actual SQLite transaction/receipt rehearsal with Node SHA-256 and workspace replay."""
import hashlib
import json
import sqlite3
import tempfile
import threading
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from advanced_shared_transaction_fixture import SharedRehearsal
from workspace_journal_fixture import run_bridge

def run():
    n=0
    def ok(v):
        nonlocal n
        assert v, f'assertion {n+1}'
        n+=1
    def rejects(fn,cls=Exception):
        try:fn()
        except cls:ok(True)
        else:ok(False)
    def hash_history(h):return hashlib.sha256(json.dumps(h,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()).hexdigest()
    def cmd(i,kind,**kw):return dict(id=f'fixture-command-{i}',epoch=1,expectedVersion=i,type=kind,**kw)
    def req(i,h,commands):return dict(schema=1,intent=f'fixture-intent-{i}',scope='advanced-self-training-v1',expectedRevision=len(h),baseDigest=hash_history(h),commands=commands)
    tenant='fixture-team';subject='fixture-owner';device='fixture-phone';date='2027-09-01';now=[100]
    scope=dict(tenant=tenant,subject=subject,epoch=1)
    setup=cmd(0,'setup',plan=dict(id='fixture-plan',label='Training week',mode='cycle',start=date,end='2027-09-07',cycles=[]))
    save=cmd(1,'save-day',date=date,raw='Session 1: Strength\nSquat 2x5 @60 kg total')
    interpret=cmd(2,'review-day',date=date,resolutions=[])
    h=[setup,save,interpret]
    l=run_bridge(scope,h,read_date=date)['day']['source']['review']['candidate']['sessions'][0]['blocks'][0]['lines'][0]
    assign=cmd(3,'assign-day',date=date,confirmed=True,rows=[dict(draftLineId=l['id'],exercise='fixture-squat',role='develop',quality='strength',basis='total',confirmed=True,setup=dict(sourceExercise='squat',equipment='fixture-barbell',target='fixture-quads',setType='working',loadConvention='total-external'))])
    h.append(assign)
    session=run_bridge(scope,h,read_date=date)['day']['workout']['sessions'][0]
    start=cmd(4,'start',date=date,sessionId=session['id'])
    record=cmd(5,'record',date=date,sessionId=session['id'],lineId=session['lines'][0]['id'],bout=1,status='completed',values=dict(reps=5,load=60,strength_direct_set=1),correctionId=None)
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(tmp)/'shared.sqlite'
        j=SharedRehearsal(path,clock=lambda:now[0],fictional=True)
        j.provision(tenant,subject,'fixture-account')
        token=j.issue(tenant,subject,device)
        other=j.issue(tenant,subject,'fixture-laptop')
        def snap(r):return j.snapshot(token,r['intent'])
        initial=req(0,[],h)
        before=snap(initial)
        rejects(lambda:j.append(token,initial,fail_at='after-first-event'),RuntimeError)
        ok(snap(initial)==before)
        rejects(lambda:j.append(token,initial,fail_at='after-receipt'),RuntimeError)
        ok(snap(initial)==before)
        ok(j.append(token,initial)['status']=='applied')
        a=snap(initial)
        ok(a['history']==h and a['advancedRevision']==4 and a['sharedRevision']==1)
        ok(a['receipt']['committedRevision']==4)
        ok(j.append(token,initial)['status']=='replayed')
        ok(snap(initial)==a)
        ok(j.append(other,initial)['status']=='held')
        ok(j.append(token,{**initial,'commands':[setup]})['status']=='held')
        # Native state changes during domain validation cannot be ignored.
        workout=req(1,h,[start,record])
        local_pause=req(9,h,[cmd(4,'pause',date=date)])
        ok(j.append(token,local_pause)['status']=='held')
        ok(snap(local_pause)['history']==h and snap(local_pause)['receipt'] is None)
        ok(j.append(token,workout,between=lambda:j.control(tenant,subject,'native-append'))['status']=='held')
        b=snap(workout);ok(b['history']==h and b['receipt'] is None and b['sharedRevision']==2)
        rejects(lambda:j.append(token,workout,fail_at='lost-response'),ConnectionError)
        # New object, same disk; fresh same-device session after response loss.
        j=SharedRehearsal(path,clock=lambda:now[0],fictional=True)
        retry=j.issue(tenant,subject,device)
        replay=j.append(retry,workout);ok(replay['status']=='replayed')
        c=snap(workout);ok(c['history']==h+[start,record] and c['advancedRevision']==6 and c['sharedRevision']==3)
        ok(c['receipt']==replay['receipt'])
        report=run_bridge(scope,c['history'],read_date=date)
        ok(len(report['ledger']['attemptHeads'])==1 and report['day']['workload']['metrics'][0]['actualKnownSubtotal']==1)
        # Two independent reviews of same baseline: one wins; the other holds.
        rec2=cmd(6,'record',date=date,sessionId=session['id'],lineId=session['lines'][0]['id'],bout=2,status='completed',values=dict(reps=5,load=61,strength_direct_set=1),correctionId=None)
        race1=req(2,c['history'],[rec2]);race2=req(3,c['history'],[{**rec2,'id':'fixture-rival','values':{**rec2['values'],'load':62}}])
        barrier=threading.Barrier(2,timeout=15)
        with ThreadPoolExecutor(2) as pool:
            futures=[pool.submit(j.append,t,r,between=barrier.wait) for t,r in [(token,race1),(other,race2)]]
            results=[f.result() for f in futures]
        ok(sorted(x['status'] for x in results)==['applied','held'])
        d=snap(race1);ok(d['advancedRevision']==7 and d['sharedRevision']==4)
        ok(len(run_bridge(scope,d['history'],read_date=date)['ledger']['attemptHeads'])==2)
        ok(j.append(token,workout)['status']=='replayed')
        close=req(4,d['history'],[cmd(7,'close',date=date,sessionId=session['id'],completion='completed')])
        ok(j.append(token,close,between=lambda:j.control(tenant,subject,'consent-off'))['status']=='held')
        ok(snap(close)['advancedRevision']==7 and snap(close)['receipt'] is None)
        ok(j.append(token,close)['status']=='held')
        j.control(tenant,subject,'consent-on')
        ok(j.append(token,workout)['status']=='held') # old consent generation
        ok(j.append(token,close,between=lambda:j.control(tenant,subject,'identity-change'))['status']=='held')
        ok(j.append(token,close,between=lambda:j.control(tenant,subject,'pause'))['status']=='held')
        ok(j.append(token,close)['status']=='held')
        ok(snap(close)['history']==d['history'])
        # Scope isolation: identical intent and command ids are independent per account.
        j.provision(tenant,'fixture-other','fixture-other-account')
        foreign=j.issue(tenant,'fixture-other',device)
        ok(j.snapshot(foreign,initial['intent'])['receipt'] is None)
        ok(j.append(foreign,initial)['status']=='applied')
        ok(j.snapshot(foreign,initial['intent'])['advancedRevision']==4)
        ok(snap(close)['advancedRevision']==7)
        next_req=req(5,h,[start,record])
        ok(j.append(foreign,next_req,between=lambda:j.control(tenant,'fixture-other','delete-review'))['status']=='held')
        ok(j.snapshot(foreign,next_req['intent'])['history']==h)
        rejects(lambda:j.issue(tenant,'fixture-other',device),PermissionError)
        j.control(tenant,subject,'revoke')
        rejects(lambda:j.append(token,close),PermissionError)
        rejects(lambda:j.append(retry,workout),PermissionError)
        rejects(lambda:j.issue(tenant,subject,device),PermissionError)
        # Session expiry and database immutability; no live credential is written.
        j.provision(tenant,'fixture-expiry','fixture-expiry-account')
        exp=j.issue(tenant,'fixture-expiry',device)
        def expire():now[0]+=301
        rejects(lambda:j.append(exp,initial,between=expire),PermissionError)
        fresh=j.issue(tenant,'fixture-expiry',device)
        ok(j.snapshot(fresh,initial['intent'])['history']==[])
        with sqlite3.connect(path) as db:
            ok(db.execute('PRAGMA integrity_check').fetchone()[0]=='ok')
            ok(db.execute('SELECT count(*) FROM events').fetchone()[0]==11)
            ok(db.execute('SELECT count(*) FROM receipts').fetchone()[0]==4)
            ok(db.execute('SELECT count(*) FROM native_events').fetchone()[0]==7)
            ok(db.execute('SELECT count(*) FROM sessions WHERE token_hash=?',(token,)).fetchone()[0]==0)
            rejects(lambda:db.execute("UPDATE events SET payload='{}'"),sqlite3.IntegrityError)
            rejects(lambda:db.execute("DELETE FROM receipts"),sqlite3.IntegrityError)
        rejects(lambda:SharedRehearsal(path,clock=lambda:100),ValueError)
        wrong=Path(tmp)/'wrong.sqlite'
        with sqlite3.connect(wrong) as db:db.execute('CREATE TABLE unrelated (id INTEGER)')
        rejects(lambda:SharedRehearsal(wrong,clock=lambda:100,fictional=True),sqlite3.Error)
    print(f'{n} shared transaction assertions passed')
if __name__=='__main__':run()
