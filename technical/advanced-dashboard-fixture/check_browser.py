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
        assert page.locator("#metrics .metric").count()==6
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
        page.emulate_media(color_scheme="dark")
        assert page.locator("#dashboard").is_visible()
        assert not errors
        raw=json.loads((root/"qualification-data.json").read_text())
        raw["trends"]["28"]["revision"]+=1
        page.route("**/qualification-data.json",lambda r:r.fulfill(status=200,json=raw))
        page.reload()
        page.get_by_text("Training summary unavailable. No records were changed.").wait_for()
        assert page.locator("#dashboard").is_hidden()
        browser.close()
finally:
    server.shutdown();server.server_close()
print("Chromium dashboard: actual replay payload, 320px layout, keyboard range selection, dark scheme, accessible measurement table, mismatched revision rejected")
