"""Isolated fictional workout prototype checks. No production or service access."""
from pathlib import Path
import os, json, hashlib
from playwright.sync_api import sync_playwright
root=Path(__file__).parent
source=root/'bfit-workout-preview.html'
if not source.exists(): source=root/'app-workout-execution-preview.html.txt'
html=source.read_text(); counts={}; errors=[]
def check(name, condition):
    assert condition,name
    counts[name]=counts.get(name,0)+1
with sync_playwright() as pw:
    launch={'executable_path':os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),'args':['--no-sandbox']}
    browser=pw.chromium.launch(**launch)
    for width in (320,390,768,1366):
        page=browser.new_page(viewport={'width':width,'height':844})
        page.on('pageerror',lambda err: errors.append(str(err)))
        page.set_content(html)
        def click(id): page.locator('#'+id).click()
        def select(k): page.select_option('#scenario',k);click('switch')
        def state(): return page.evaluate('structuredClone(current())')
        def entry(v): page.locator('#actual').fill(v)
        def heading(t): return page.locator('h1').inner_text()==t
        def geom(): return page.evaluate('document.documentElement.scrollWidth<=innerWidth && [...document.querySelectorAll("main button:not([disabled]),main input")].every(x=>x.getBoundingClientRect().height>=44&&x.getBoundingClientRect().width>=44)')
        for kind in ('free','paid','coached','interval'):
            select(kind); check('initial layout',geom());check('zero initial work',len(state()['entries'])==0);check('safety before timer',page.evaluate("!!(document.querySelector('#safety').compareDocumentPosition(document.querySelector('#startTimer')) & Node.DOCUMENT_POSITION_FOLLOWING)"))
            for val in ('','0','-1','1.5','abc','9999'):
                entry(val);click('log');check('reject invalid input',len(state()['entries'])==0 and 'valid whole number' in page.locator('#feedback').inner_text())
            if kind=='interval':
                click('startTimer');check('interval timer starts before entry',state()['rest'] is not None);click('stopTimer')
            click('previous');check('previous value not auto-confirmed',len(state()['entries'])==0 and page.locator('#actual').input_value()==('20' if kind=='interval' else '5'))
            click('log');check('single explicit confirmation',len(state()['entries'])==1);check('unit retained',state()['entries'][0]['unit']==('seconds' if kind=='interval' else 'reps'))
            click('startTimer');check('timer starts',state()['rest'] is not None)
            page.evaluate('current().rest.end=performance.now()-1;updateClock()');check('elapsed time no automatic completion',page.locator('#clock').inner_text()=='0' and len(state()['entries'])==1)
            click('stopTimer');check('manual stop',state()['rest'] is None)
            click('undo');check('undo restores draft',len(state()['entries'])==0 and page.locator('#actual').input_value()==('20' if kind=='interval' else '5'))
            click('log');entry('7');click('reference');check('reference view',heading('Exercise reference'));click('back');check('reference retains work/draft',len(state()['entries'])==1 and page.locator('#actual').input_value()=='7')
            click('substitute');check('no unapproved substitution',heading('Exercise options') and 'No replacement has been selected' in page.locator('main').inner_text());click('back');check('substitution returns to workout',heading('Workout') and page.locator('#actual').input_value()=='7')
            click('startTimer');click('pause');check('pause preserves confirmed work and draft',state()['status']=='paused' and state()['draft']=='7' and len(state()['entries'])==1 and state()['rest'] is None)
            click('resume');check('resume same page',heading('Workout') and page.locator('#actual').input_value()=='7')
            click('log');check('second entry',len(state()['entries'])==2);click('review');check('explicit review no completion',state()['status']=='active' and heading('Review sample work'));click('back');check('review return',heading('Workout') and len(state()['entries'])==2)
            if kind in ('free','coached'):
                entry('8');click('log');check('third slot',len(state()['entries'])==3);check('no fourth slot',page.locator('#log').count()==0);click('review');click('confirmFinish');check('full explicit finish',state()['status']=='finished' and state()['finish']=='all sample slots recorded');check('no completion credit', 'No real completion credit' in page.locator('main').inner_text())
            elif kind=='paid':
                click('review');click('confirmFinish');check('partial explicit finish',state()['finish']=='partial sample record' and state()['status']=='finished')
            else:
                click('reference');click('safety');check('hold from reference',state()['status']=='held' and len(state()['entries'])==2 and heading('Training paused'));check('no hold bypass',page.locator('#resume,#log,#confirmFinish,#startTimer').count()==0)
            check('final layout',geom())
        for kind in ('held','unknown'):
            select(kind);check('preexisting hold prevents logging',page.locator('#log,#resume,#startTimer,#review').count()==0);check('blocked geometry',geom())
        select('free');check('scenario identity retained',state()['identity']=='fixture-free-v1' and len(state()['entries'])==3)
        select('interval');check('scenario safety state retained',state()['status']=='held' and len(state()['entries'])==2)
        for target in ('review','substitute'):
            page.close();page=browser.new_page(viewport={'width':width,'height':844});page.on('pageerror',lambda err: errors.append(str(err)));page.set_content(html)
            entry('5');click('log');click('startTimer');click(target);click('safety');check('hold from '+target,state()['status']=='held' and state()['rest'] is None and len(state()['entries'])==1 and heading('Training paused'));check('no held action from '+target,page.locator('#resume,#log,#confirmFinish,#startTimer').count()==0)
        page.close();page=browser.new_page(viewport={'width':width,'height':844});page.on('pageerror',lambda err: errors.append(str(err)));page.set_content(html);check('no durable storage claim',len(state()['entries'])==0 and 'Closing or reloading this page discards the demo' in page.locator('.demo').inner_text())
        if width in (320,390):
            page.screenshot(path=str(root/f'workout-{width}.png'),full_page=True)
        page.close()
    browser.close()
assert not errors,errors
result={'source_sha256':hashlib.sha256(source.read_bytes()).hexdigest(),'widths':[320,390,768,1366],'passed':sum(counts.values()),'checks':counts,'page_errors':errors}
print(json.dumps(result,indent=2))
