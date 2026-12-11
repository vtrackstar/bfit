"""Browser qualification for disposable generated dashboard data."""
import http.server,json,threading
from functools import partial
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent
server=http.server.ThreadingHTTPServer(("127.0.0.1",0),partial(http.server.SimpleHTTPRequestHandler,directory=str(root)))
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f"http://127.0.0.1:{server.server_port}/"
try:
    with sync_playwright() as p:
        browser=p.chromium.launch()
        page=browser.new_page(viewport={"width":320,"height":700})
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.goto(url)
        page.locator("#dashboard").wait_for(state="visible")
        assert page.locator("#calendar li").count()==7
        assert page.locator("#calendar li").first.evaluate("e=>parseFloat(getComputedStyle(e).fontSize)>=14&&e.getBoundingClientRect().width>=250")
        assert page.locator("#calendar li").first.evaluate("e=>e.getBoundingClientRect().height>=44")
        page.set_viewport_size({"width":768,"height":844})
        assert page.locator("#calendar").evaluate("e=>getComputedStyle(e).gridTemplateColumns.split(' ').length===7")
        page.set_viewport_size({"width":320,"height":700})
        assert page.locator("#metrics .metric").count()==6
        assert page.locator("#metrics .metric:visible").count()==5
        assert page.locator("#comparison-detail").is_hidden()
        before=page.locator("#metrics").text_content()
        detailed=page.get_by_role("button",name="Detailed",exact=True)
        detailed.focus();page.keyboard.press("Enter")
        assert detailed.get_attribute("aria-pressed")=="true"
        assert page.locator("#metrics .metric:visible").count()==6
        assert "Higher is better" in page.locator("#comparison-detail").inner_text()
        assert page.locator("#metrics").text_content()==before
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert page.locator("#recovery-panel").get_attribute("open") is None
        page.get_by_text("Recovery check-ins (optional)",exact=True).click()
        assert "Average reported sleep: 8 hours" in page.locator("#recovery-summary").inner_text()
        assert page.locator("#recovery-summary").inner_text().count("1 of 7 days reported")==3
        assert "2027-09-01 · 2 rating 1-5" in page.locator("#recovery-summary").inner_text()
        assert "2027-09-02 · 4 rating 1-5" in page.locator("#recovery-summary").inner_text()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.get_by_text("Recovery check-ins (optional)",exact=True).click()
        page.get_by_role("button",name="Simple",exact=True).click()
        assert page.locator("#metrics .metric:visible").count()==5
        assert page.locator("#comparison-detail").is_hidden()
        assert page.locator("#native").inner_text().count("Period totals unavailable")==2
        assert page.locator("#comparison").inner_text().startswith("Window best: 59 kg")
        assert page.get_by_role("table").count()==1
        assert page.locator("#measurements tbody tr").count()==1
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        button=page.get_by_role("button",name="28 days")
        button.focus();page.keyboard.press("Enter")
        assert button.get_attribute("aria-pressed")=="true"
        assert page.locator("#calendar li").count()==28
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.get_by_role("button",name="View assigned workout").click()
        page.locator("#workout").wait_for(state="visible")
        assert page.locator("#dashboard").is_hidden()
        assert page.locator("#workout-heading").evaluate("e=>e===document.activeElement")
        assert "Previous comparable results · 2027-09-01" in page.locator("#workout-lines").inner_text()
        assert "load 58 kg" in page.locator("#workout-lines").inner_text()
        assert "load 59 kg" in page.locator("#workout-lines").inner_text()
        assert "2 prescribed bouts · 0 recorded" in page.locator("#workout-lines").inner_text()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.get_by_role("button",name="Back to overview").click()
        assert page.locator("#open-workout").evaluate("e=>e===document.activeElement")
        assert page.locator("#calendar li").count()==28
        page.emulate_media(color_scheme="dark")
        assert page.locator("#dashboard").is_visible()
        assert not errors
        raw=json.loads((root/"qualification-data.json").read_text())
        raw["trends"]["28"]["revision"]+=1
        page.route("**/qualification-data.json",lambda r:r.fulfill(status=200,json=raw))
        page.reload()
        page.get_by_text("Training summary unavailable. No records were changed.").wait_for()
        assert page.locator("#dashboard").is_hidden()
        page.unroute("**/qualification-data.json")
        raw["trends"]["28"]["revision"]-=1
        raw["workout"]["revision"]+=1
        page.route("**/qualification-data.json",lambda r:r.fulfill(status=200,json=raw))
        page.reload()
        page.get_by_text("Training summary unavailable. No records were changed.").wait_for()
        assert page.locator("#workout").is_hidden()
        browser.close()
finally:
    server.shutdown();server.server_close()
print("Chromium dashboard: actual replay payload, 320px layout, keyboard range selection, dark scheme, accessible measurement table, mismatched revision rejected")
