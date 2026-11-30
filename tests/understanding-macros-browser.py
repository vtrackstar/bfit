"""Browser smoke checks for the Understanding Macros release. Run from repo root."""
import re
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from pathlib import Path
from hashlib import sha256
from playwright.sync_api import sync_playwright

# Verify the actual XLSX (not just its download name or checksum).
import json
import zipfile
import xml.etree.ElementTree as ET

ns={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
workbook_path=Path('guides/understanding-macros/BFit_Reader_Estimator_Starter.xlsx')
html=Path('guides/understanding-macros/index.html').read_text(encoding='utf-8')
bank=json.loads(re.search(r'const bank=(\[\[.*?\]\]),meals=',html).group(1))

with zipfile.ZipFile(workbook_path) as z:
    root=ET.fromstring(z.read('xl/workbook.xml'))
    assert [x.attrib['name'] for x in root.findall('s:sheets/s:sheet',ns)]==[
        'Start Here','Diet Estimation','Food Database','Fast Food Bank','Your Labels']
    strings_root=ET.fromstring(z.read('xl/sharedStrings.xml'))
    shared=[''.join(n.text or '' for n in si.findall('.//s:t',ns)) for si in strings_root.findall('s:si',ns)]
    def cells(sheet):
        return {c.attrib['r']:c for c in ET.fromstring(z.read(f'xl/worksheets/sheet{sheet}.xml')).findall('.//s:sheetData/s:row/s:c',ns)}
    def value(c):
        if c.attrib.get('t')=='inlineStr':
            return ''.join(n.text or '' for n in c.findall('.//s:t',ns))
        v=c.findtext('s:v',default='',namespaces=ns)
        if c.attrib.get('t')=='s':return shared[int(v)]
        if c.attrib.get('t')=='str':return v
        return float(v) if v else None
    def formula(c):return c.findtext('s:f',default='',namespaces=ns).lstrip('=')
    records=[]
    for sheet,count in [(3,10),(4,15)]:
        data=cells(sheet)
        for row in range(2,count+2):
            records.append([value(data[f'{col}{row}']) for col in 'ABCDEFG'])
    assert records==[r[:7] for r in bank], 'Workbook food names, serving units or nutrition values differ from web estimator'
    diet=cells(2)
    for row in range(2,32):
        for col,index in [('E',4),('F',5),('G',6),('H',7)]:
            f=formula(diet[f'{col}{row}'])
            assert f'C{row}/' in f and f',{index},FALSE)' in f
            assert "'Food Database'!$A$2:$H$11" in f and "'Fast Food Bank'!$A$2:$H$16" in f and "'Your Labels'!$A$2:$H$11" in f
        assert formula(diet[f'I{row}']) and formula(diet[f'J{row}'])
    for row in range(2,8):
        for total,source in zip('LMNO','EFGH'):
            assert formula(diet[f'{total}{row}'])=='SUMIF($J$2:$J$31,K%d,$%s$2:$%s$31)' % (row,source,source)
    for col in 'EFGH':
        assert any(formula(c).replace('$','')=='SUM(%s2:%s31)' % (col,col) for c in diet.values()), 'Missing whole-day sum '+col
print('PASS workbook 25 food rows, 120 nutrient row formulas, 24 meal totals and four daily totals (formula structure, not Excel recalculation)')

class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


with ThreadingHTTPServer(('127.0.0.1', 0), QuietHandler) as server, sync_playwright() as p:
    Thread(target=server.serve_forever, daemon=True).start()
    hub=f'http://127.0.0.1:{server.server_port}/'
    guide=hub+'guides/understanding-macros/'
    browser=p.chromium.launch(headless=True)
    for width in (320,375,390,768,1280):
        page=browser.new_page(viewport={'width':width,'height':900}, is_mobile=width<768, has_touch=width<768)
        errors=[]
        page.on('pageerror',lambda exc:errors.append(str(exc)))
        page.goto(guide)
        assert page.title()=='Understanding Macros | BFit'
        assert page.locator('h2').count()==7
        assert page.locator('body').evaluate('(e)=>e.scrollWidth <= window.innerWidth'), f'page overflow {width}'
        picker=page.locator('#chapterSelect')
        if width >= 768:
            picker.focus()
            picker.press('ArrowDown')
            page.wait_for_selector('#macros')
            assert page.locator('#macros > h2').evaluate('(h)=>h===document.activeElement')
        picker.select_option('plate')
        assert page.locator('#minus-2').is_disabled()
        page.get_by_role('button',name='Add half example amount of Beans').click()
        assert '32.5 calories' in page.locator('#plate-total').inner_text()
        assert '0.25 side' in page.locator('#amount-2').inner_text()
        page.get_by_role('button',name='Add half example amount of Beans').press('Enter')
        assert '65 calories' in page.locator('#plate-total').inner_text()
        page.locator('#undo').click()
        assert '32.5 calories' in page.locator('#plate-total').inner_text()
        page.locator('#reset').click()
        assert '0 calories' in page.locator('#plate-total').inner_text()
        for i in range(4):
            page.locator(f'#plus-{i}').click()
            page.locator(f'#plus-{i}').click()
        assert '440 calories' in page.locator('#plate-total').inner_text()
        assert 'Protein 39 g' in page.locator('#plate-total').inner_text()
        picker.select_option("workday")
        for i in range(5):page.locator('#next').click()
        assert '2036 calories, 127.2 g protein' in page.locator('#day-step').inner_text()
        picker.select_option("routine")
        page.locator('#yogurt').select_option('1')
        assert '2,036 calories, 127.2 g protein' in page.locator('#yogurt-result').inner_text()
        page.locator('#yogurt').select_option('2')
        assert '2,116 calories, 141.2 g protein' in page.locator('#yogurt-result').inner_text()
        picker.select_option("portions")
        page.locator('#portion-demo').select_option('2')
        assert '28 g protein' in page.locator('#portion-result').inner_text()
        picker.select_option("routine")
        page.locator('#est-sample').click()
        assert '2036 calories' in page.locator('#est-day').inner_text()
        assert 'Protein 127.2 g' in page.locator('#est-day').inner_text()
        assert '105' in page.locator('#est-totals tr').filter(has_text='Pre-Workout').inner_text()
        assert '80' in page.locator('#est-totals tr').filter(has_text='Post-Workout').inner_text()
        page.locator('#est-reset').click()
        assert '0 calories' in page.locator('#est-day').inner_text()
        page.locator('#est-meal').select_option('Pre-Workout')
        page.locator('#est-food').select_option('custom')
        page.locator('#est-fat').fill('-1')
        assert not page.locator('#est-fat').evaluate('(input) => input.checkValidity()')
        page.locator('#est-food').select_option('10')
        assert page.locator('#est-fat').is_disabled()
        assert 'One serving is 4 oz.' in page.locator('#est-amount-label').inner_text()
        page.locator('#est-amount').fill('0.5')
        page.get_by_role('button',name='Add food',exact=True).click()
        assert '65 calories' in page.locator('#est-day').inner_text()
        page.locator('#est-meal').select_option('Post-Workout')
        page.locator('#est-food').select_option('custom')
        assert page.locator('#est-fat').input_value() == '-1'
        assert page.locator('#est-fat').is_enabled()
        page.locator('#est-name').fill('Yogurt from my label')
        for key,val in [('cal','80'),('fat','0'),('carb','6'),('protein','14')]:
            page.locator('#est-'+key).fill(val)
        page.get_by_role('button',name='Add food',exact=True).click()
        assert '145 calories' in page.locator('#est-day').inner_text()
        assert 'Protein 18 g' in page.locator('#est-day').inner_text()
        with page.expect_download() as download:
            page.locator('#est-download').click()
        assert download.value.suggested_filename=='BFit-macro-estimate.csv'
        csv=Path(download.value.path()).read_text()
        assert 'Yogurt from my label' in csv and '"Whole day","","","145"' in csv
        with page.expect_download() as workbook:
            page.locator('a[download][href$=".xlsx"]').click()
        assert workbook.value.suggested_filename=='BFit_Reader_Estimator_Starter.xlsx'
        assert sha256(Path(workbook.value.path()).read_bytes()).hexdigest()=='6d35913dd6f3b933eadb9dafe1ff83c28779a26ec99e517a1b3764db172c42de'
        # Individually finite inputs must not overflow the whole-day total.
        page.locator('#est-name').fill('Overflow test')
        page.locator('#est-cal').fill('1e308')
        page.get_by_role('button',name='Add food',exact=True).click()
        before=page.locator('#est-day').inner_text()
        count=page.locator('#est-rows tr').count()
        page.get_by_role('button',name='Add food',exact=True).click()
        assert 'too large' in page.locator('#est-status').inner_text()
        assert page.locator('#est-rows tr').count()==count
        assert page.locator('#est-day').inner_text()==before
        assert 'Infinity' not in before
        page.locator('#est-undo').click()
        assert '145 calories' in page.locator('#est-day').inner_text()
        page.locator('#est-rows tr').last.get_by_role('button').click()
        assert '65 calories' in page.locator('#est-day').inner_text()
        page.locator('#est-undo').click()
        assert '145 calories' in page.locator('#est-day').inner_text()
        assert page.locator('body').evaluate('(e)=>e.scrollWidth <= window.innerWidth')
        assert not errors,errors
        # Follow every chapter on both guides, including the endpoints.
        for slug, first in [('understanding-macros','macros'), ('mobility','learn')]:
            address=hub+'guides/'+slug+'/'
            if slug=='mobility':
                page.goto(address+'#ninety')
                assert page.locator('#ninety').is_visible()
                assert '90/90' in page.title()
            chapters=picker.locator('option').evaluate_all('(options)=>options.slice(1).map(o=>o.value)')
            assert chapters[0]==first
            for i, chapter in enumerate(chapters):
                picker.select_option(chapter)
                page.wait_for_function("(id)=>location.hash === '#'+id && !document.getElementById(id).hidden",arg=chapter)
                section=page.locator('#'+chapter)
                assert section.locator(':scope > h2').evaluate('(h)=>document.activeElement===h')
                assert page.locator('body').evaluate('(e)=>e.scrollWidth <= innerWidth')
                nav=page.locator('[data-guide-pager]:visible, .chapter-links:visible')
                for label, neighbor in [('Previous',i-1),('Next',i+1)]:
                    link=nav.get_by_role('link',name=re.compile('^'+label+': '))
                    if 0 <= neighbor < len(chapters):
                        assert link.get_attribute('href')=='#'+chapters[neighbor]
                    else:
                        assert link.count()==0
                if i==0:
                    nav.get_by_role('link',name=re.compile('^Next: ')).press('Enter')
                    page.wait_for_selector('#'+chapters[1])
                    page.go_back()
                    page.wait_for_selector('#'+first)
                nav.get_by_role('link',name='Contents',exact=True).click()
                page.wait_for_selector('#guide-chapters')
            if slug=='understanding-macros':
                picker.select_option('plate')
                assert '440 calories' in page.locator('#plate-total').inner_text()
                page.locator('#plus-1').click()
                total=page.locator('#plate-total').inner_text()
                page.locator('#plate .chapter-links a[href="#sources"]').press('Enter')
                page.wait_for_selector('#sources')
                page.go_back()
                page.wait_for_selector('#plate')
                assert page.locator('#plate-total').inner_text()==total
                picker.select_option('routine')
                assert '145 calories' in page.locator('#est-day').inner_text()
            else:
                page.locator('#guide-chapters a[href="#ninety"]').press('Enter')
                page.wait_for_selector('#ninety')
                page.reload()
                page.wait_for_selector('#ninety')
                page.locator('footer a[href="../build-your-mobility/"]').click()
                assert page.title()=='Build Your Mobility · BFit'
                page.go_back()
                page.wait_for_selector('#ninety')
        assert page.locator('body').evaluate('(e)=>e.scrollWidth <= window.innerWidth')
        assert not errors,errors
        page.goto(hub)
        assert page.locator('a[href="guides/understanding-macros/"]').count()==1
        page.close()
        print(f'PASS browser viewport {width}px')
    browser.close()
