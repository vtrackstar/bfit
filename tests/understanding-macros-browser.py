"""Browser smoke checks for the Understanding Macros release. Run from repo root."""
from pathlib import Path
from hashlib import sha256
from playwright.sync_api import sync_playwright

root=Path.cwd()
guide=(root/'guides/understanding-macros/index.html').as_uri()
hub=(root/'index.html').as_uri()
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True)
    for width in (375,768,1280):
        page=browser.new_page(viewport={'width':width,'height':900})
        errors=[]
        page.on('pageerror',lambda exc:errors.append(str(exc)))
        page.goto(guide)
        assert page.title()=='Understanding Macros | BFit'
        assert page.locator('h2').count()==7
        assert page.locator('body').evaluate('(e)=>e.scrollWidth <= window.innerWidth'), f'page overflow {width}'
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
        for i in range(5):page.locator('#next').click()
        assert '2036 calories, 127.2 g protein' in page.locator('#day-step').inner_text()
        page.locator('#yogurt').select_option('1')
        assert '2,036 calories, 127.2 g protein' in page.locator('#yogurt-result').inner_text()
        page.locator('#yogurt').select_option('2')
        assert '2,116 calories, 141.2 g protein' in page.locator('#yogurt-result').inner_text()
        page.locator('#portion-demo').select_option('2')
        assert '28 g protein' in page.locator('#portion-result').inner_text()
        page.locator('#est-sample').click()
        assert '2036 calories' in page.locator('#est-day').inner_text()
        assert 'Protein 127.2 g' in page.locator('#est-day').inner_text()
        assert '105' in page.locator('#est-totals tr').filter(has_text='Pre-Workout').inner_text()
        assert '80' in page.locator('#est-totals tr').filter(has_text='Post-Workout').inner_text()
        page.locator('#est-reset').click()
        assert '0 calories' in page.locator('#est-day').inner_text()
        page.locator('#est-meal').select_option('Pre-Workout')
        page.locator('#est-food').select_option('10')
        page.locator('#est-amount').fill('0.5')
        page.get_by_role('button',name='Add food',exact=True).click()
        assert '65 calories' in page.locator('#est-day').inner_text()
        page.locator('#est-meal').select_option('Post-Workout')
        page.locator('#est-food').select_option('custom')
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
        page.locator('#est-rows tr').last.get_by_role('button').click()
        assert '65 calories' in page.locator('#est-day').inner_text()
        page.locator('#est-undo').click()
        assert '145 calories' in page.locator('#est-day').inner_text()
        assert page.locator('body').evaluate('(e)=>e.scrollWidth <= window.innerWidth')
        assert not errors,errors
        page.goto(hub)
        assert page.locator('a[href="guides/understanding-macros/"]').count()==1
        page.close()
        print(f'PASS browser viewport {width}px')
    browser.close()
