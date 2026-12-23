# Isolated browser probe for the fictional preview. Not production acceptance.
# Requires Python Playwright and an installed Chromium; set CHROMIUM_PATH if necessary.
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

p = Path(__file__).with_name('app-experience-prototype.html.txt')
checks = keyboard = reference = boundaries = 0
scenarios = ('new','free','resume','rest','review','hold','complete','paid','coached','former','unknown')
expected = ('Train','Session','Session','Train','Check','Safety','Train','Session','Session','Progress','Recovery')
with sync_playwright() as pw:
    options = {}
    if os.environ.get('CHROMIUM_PATH'):
        options['executable_path'] = os.environ['CHROMIUM_PATH']
    b = pw.chromium.launch(**options)
    for w in (320,390,768,1366):
        page = b.new_page(viewport={'width':w,'height':844})
        errors = []
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.set_content(p.read_text(encoding='utf-8'))
        for state,target in zip(scenarios,expected):
            page.select_option('#scenario',state)
            assert page.locator('h1').inner_text()=='Today'
            assert page.locator('[aria-current=page]').inner_text().endswith('Today')
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            if state in ('hold','unknown'):
                assert page.get_by_role('button',name='Preview session',exact=True).count()==0
            page.locator('main button').first.click()
            assert page.locator('h1').inner_text()==target
            assert page.evaluate("document.activeElement.id==='screen'")
            for tab in ('Train','Progress','Learn','More','Today'):
                page.locator(f'[data-tab={tab}]').click()
                assert page.locator('h1').inner_text()==tab
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
                checks += 1
            checks += 1
        for state in ('free','paid','coached','former','hold','unknown'):
            page.select_option('#scenario',state)
            page.locator('[data-tab=Progress]').click()
            assert page.get_by_role('button',name='Preview export',exact=True).count()==1
            page.locator('[data-tab=More]').click()
            assert page.get_by_role('button',name='Coaching area',exact=True).count()==int(state=='coached')
            boundaries += 1
        page.select_option('#scenario','free')
        page.get_by_role('button',name='Preview session',exact=True).click()
        page.get_by_role('button',name='Exercise reference',exact=True).click()
        assert page.get_by_role('heading',name='Exercise reference',exact=True).count()==1
        page.get_by_role('button',name='Return to session',exact=True).click()
        assert page.locator('h1').inner_text()=='Session'
        reference += 1
        page.locator('[data-tab=Learn]').click()
        for name in ('Exercise library','Foundations','Mobility','Understanding Macros'):
            page.get_by_role('button',name=name,exact=False).click()
            assert page.get_by_role('heading',name=name,exact=True).count()==1
            page.get_by_role('button',name='Return to Learn',exact=True).click()
            reference += 1
        for tab in ('Today','Train','Progress','Learn','More'):
            page.locator(f'[data-tab={tab}]').click()
            for _ in range(page.locator('main button').count()):
                page.keyboard.press('Tab')
                assert page.evaluate("document.activeElement.matches('main button')")
                assert page.evaluate("(()=>{const r=document.activeElement.getBoundingClientRect(),n=document.querySelector('nav').getBoundingClientRect();return r.top>=-1&&r.bottom<=n.top+1&&r.height>=44&&r.width>=44})()")
                keyboard += 1
        assert not errors, errors
        page.close()
    b.close()
assert (checks,boundaries,reference,keyboard)==(264,24,20,64)
print(f'PASS: {checks} state/action and tab checks; {boundaries} access boundary checks; {reference} reference round trips; {keyboard} keyboard/target geometry checks across four viewport widths (Chromium).')
