"""Expanded authored workout in actual browser and loopback journal; fictional only."""
import os
import tempfile
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from durable_workspace_server_fixture import create_server
DATE='2027-09-03'
def seed(journal,token):
    def add(kind,**kw):
        v=journal.read(token)['version']
        journal.append(token,dict(id=f'fixture-athletic-seed-{v}',epoch=1,expectedVersion=v,type=kind,**kw))
    add('save-day',date=DATE,raw='Session 1: Track\n2 x 10m hill sprint\n2 x 10m sled sprint\n3 x 5 alternate bounds total @ 1 contact per rep\nSession 2: Strength\nSuperset A: 2 rounds\nPush-up x 8 per round total\nSplit squat x 5 per round per side\nEnd superset\nSession 3: General\n3 x 4 throws med ball total\n2 x 20m carry farmer walk total\n2 x 30s static mobility calf stretch total')
    add('review-day',date=DATE,resolutions=[])
    lines=[l for s in journal.report(token,date=DATE)['day']['source']['review']['candidate']['sessions'] for b in s['blocks'] for l in b['lines']]
    def strength(source,target):return dict(sourceExercise=source,equipment='fixture-bodyweight',target=target,setType='working')
    def general(source,load=None):return dict(sourceExercise=source,equipment='fixture-equipment',protocol='fixture-task',loadKg=load,qualifiesAerobic=False)
    rows=[
        dict(exercise='fixture-hill',quality='acceleration',setup=dict(modality='hill',gradePercent=5,sledKg=None,start='standing',timing='gates',effort='max-intent')),
        dict(exercise='fixture-sled',quality='acceleration',setup=dict(modality='sled',gradePercent=0,sledKg=15,start='standing',timing='gates',effort='max-intent')),
        dict(exercise='fixture-bounds',quality='plyometric',setup=dict(sourceExercise='alternate bounds',surface='fixture-track',contactsPerRep=1,contactConvention='ground-contacts')),
        dict(exercise='fixture-push-up',quality='strength',setup=strength('push-up','fixture-press')),
        dict(exercise='fixture-split-squat',quality='hypertrophy',basis='per-side',setup=strength('split squat','fixture-quads')),
        dict(exercise='fixture-ball',quality='throw',setup=general('med ball',3)),
        dict(exercise='fixture-farmer',quality='carry',setup=general('farmer walk',20)),
        dict(exercise='fixture-calf',quality='mobility',setup=general('calf stretch'))]
    assert len(lines)==len(rows)
    add('assign-day',date=DATE,confirmed=True,rows=[dict(dict(draftLineId=l['id'],role='develop',basis='total',confirmed=True),**r) for r,l in zip(rows,lines)])
def run():
    with tempfile.TemporaryDirectory() as tmp:
        server,journal,token=create_server(Path(tmp)/'expanded.sqlite',fictional=True)
        seed(journal,token)
        version=journal.read(token)['version']
        thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
        url=f'http://127.0.0.1:{server.server_port}/'
        try:
            with sync_playwright() as p:
                engine=os.environ.get('BFIT_BROWSER','chromium')
                browser=getattr(p,engine).launch()
                ctx=browser.new_context(viewport={'width':390,'height':844})
                page=ctx.new_page()
                def click(label):page.get_by_role('button',name=label,exact=True).click()
                def message(value):expect(page.locator('#message')).to_have_text(value,timeout=20000)
                def local():expect(page.get_by_role('heading',name='Downloaded training day — offline logging')).to_be_visible(timeout=20000)
                def choose(i):page.get_by_role('button',name=f'Session {i} —',exact=False).click()
                def result(i,values,status='completed'):
                    page.get_by_label(f'Complex result status {i}',exact=True).select_option(status)
                    for k,v in values.items():page.get_by_label(f'Complex {k} {i}',exact=True).fill(str(v))
                    click(f'Save complex result {i}');message('Workout entry saved locally.')
                def start():click('Start this session');message('Workout entry saved locally.')
                def close():click('Finish this session partial');message('Workout entry saved locally.')
                page.goto(url);message('Saved records loaded.')
                click('Prepare offline opening')
                expect(page.locator('#shell-status')).to_have_text('Offline opening prepared on this browser.',timeout=20000)
                page.get_by_label('Sample date').select_option(DATE);message('Saved records loaded.')
                click('Download training day for offline logging');local()
                if engine=='webkit':server.fixture_service_unavailable=True
                else:server.fixture_network_available=False;ctx.set_offline(True)
                page.reload();local()
                assert page.locator('meta[name="fixture-nonce"]').get_attribute('content')==''
                start()
                result(1,{'distance':10,'elapsed':1.9})
                result(3,{'distance':9.5,'elapsed':2.3})
                result(5,{'contacts':4,'reps':4},'partial')
                close()
                choose(2);start()
                result(1,{'reps':8,'strength_direct_set':1})
                result(2,{'reps':5,'hypertrophy_direct_set':1})
                result(3,{'reps':3},'partial')
                close()
                choose(3);start()
                result(1,{'reps':4})
                result(4,{'distance':18,'load':20})
                result(6,{'hold':27})
                close()
                expect(page.locator('#complex-command-count')).to_have_text('0 of 15 commands acknowledged')
                assert journal.read(token)['version']==version
                page.reload();local()
                expect(page.locator('#complex-command-count')).to_have_text('0 of 15 commands acknowledged')
                server.fixture_network_available=True;server.fixture_service_unavailable=False
                if engine!='webkit':ctx.set_offline(False)
                click('Reconnect and reopen');local()
                server.fixture_lose_next_receipt=True
                click('Confirm and synchronize training day')
                expect(page.get_by_role('button',name='Retry training day synchronization')).to_be_visible(timeout=20000)
                assert journal.read(token)['version']==version+1
                click('Retry training day synchronization');message('Training day synchronized.')
                report=journal.report(token,date=DATE)
                assert report['version']==version+15 and len(report['ledger']['attemptHeads'])==9
                metrics=report['day']['workload']['metrics']
                def bin(name,basis=None):return next(m['actualKnownSubtotal'] for m in metrics if m['measure']==name and (basis is None or m['basis']==basis))
                assert sorted(m['actualKnownSubtotal'] for m in metrics if m['measure']=='acceleration_distance')==[9.5,10]
                assert bin('plyometric_contacts')==4 and bin('strength_direct_sets')==1
                assert bin('hypertrophy_direct_sets','left')==1 and bin('hypertrophy_direct_sets','right') is None
                assert bin('throw_repetitions')==4 and bin('carry_distance')==18 and bin('mobility_static')==27
                ctx.close();browser.close()
            print(f'{engine}: expanded athletic UI, nine distinct actuals, fifteen exact commands, offline restore and workload projection passed')
        finally:
            server.fixture_network_available=True;server.fixture_service_unavailable=False
            server.shutdown();server.server_close();thread.join(timeout=5)
if __name__=='__main__':run()
