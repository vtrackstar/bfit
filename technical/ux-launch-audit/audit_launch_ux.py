"""Read-only public beta and fictional private logger UX evidence.
Screenshots contain only public or generated data. No provider sign-in,
real customer records, public mutation, or production release admission.
"""
import json,sys,tempfile,threading
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/"technical/advanced-tracking"))
from durable_workspace_server_fixture import create_server
from check_expanded_athletic_offline_browser import seed,DATE
OUT=Path(sys.argv[1]);OUT.mkdir(parents=True,exist_ok=True)
PUBLIC="https://bfit-app.trainwithbfit.workers.dev/bfit/app/app/index.html"
WIDTHS=(320,390,768,1366)
results=[]
measure="""()=>{const root=document.documentElement;
 const shown=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';
 const buttons=[...document.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea,summary,[role=button]')].filter(shown);
 const inview=e=>{const r=e.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth};
 const name=e=>(e.getAttribute('aria-label')||e.innerText||e.labels?.[0]?.innerText||e.getAttribute('title')||e.getAttribute('alt')||'').trim().slice(0,100);
 const small=buttons.filter(e=>{const r=e.getBoundingClientRect();return r.width<43.5||r.height<43.5}).map(name);
 const enabled=buttons.filter(e=>!e.disabled);
 return {viewport:innerWidth,scroll:root.scrollWidth,heading:[...document.querySelectorAll('h1')].filter(shown).map(e=>e.innerText),controls:buttons.length,firstViewportControls:enabled.filter(inview).map(name),smallControls:small,unnamedControls:enabled.filter(e=>!name(e)).map(e=>e.tagName),tabs:[...document.querySelectorAll('nav')].filter(shown).map(e=>e.innerText),status:[...document.querySelectorAll('[role=status]')].filter(shown).map(e=>e.innerText),textChars:document.body.innerText.length,technicalTerms:[...new Set((document.body.innerText.match(/prescribed bouts|commands acknowledged|qualifying strength set|revision|protocol version|fixture|synchronization/gi)||[]).map(x=>x.toLowerCase()))]};}"""
def capture(page,label,width):
    m=page.evaluate(measure);m.update(screen=label,width=width)
    page.screenshot(path=str(OUT/(label+"-"+str(width)+".png")),full_page=True,animations="disabled",timeout=15000)
    results.append(m);print("BFIT_UX_SCREEN "+json.dumps(m,ensure_ascii=True),flush=True)
def audit():
    with tempfile.TemporaryDirectory() as tmp:
        server,journal,token=create_server(Path(tmp)/"ux.sqlite",fictional=True)
        seed(journal,token);before=journal.read(token)["version"]
        thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
        try:
            with sync_playwright() as p:
                browser=p.chromium.launch()
                for w in WIDTHS:
                    ctx=browser.new_context(viewport={"width":w,"height":844})
                    page=ctx.new_page()
                    try:
                        page.goto(PUBLIC,wait_until="domcontentloaded",timeout=20000)
                        page.locator("body").wait_for()
                        page.wait_for_timeout(1500)
                        capture(page,"public-guest-entry",w)
                        if page.url.split("?")[0]!=PUBLIC:print("BFIT_UX_HOLD public redirect",flush=True)
                    except Exception as e:
                        print("BFIT_UX_HOLD public entry "+type(e).__name__,flush=True)
                    finally:ctx.close()
                    ctx=browser.new_context(viewport={"width":w,"height":844})
                    page=ctx.new_page()
                    page.goto(f"http://127.0.0.1:{server.server_port}/")
                    expect(page.locator("#message")).to_have_text("Saved records loaded.",timeout=20000)
                    page.get_by_label("Sample date").select_option(DATE)
                    expect(page.locator("#message")).to_have_text("Saved records loaded.",timeout=20000)
                    capture(page,"advanced-today",w)
                    page.get_by_role("button",name="Download training day for offline logging",exact=True).click()
                    expect(page.get_by_role("heading",name="Downloaded training day — offline logging")).to_be_visible()
                    capture(page,"advanced-downloaded-day",w)
                    nav=page.get_by_role("group",name="Downloaded training sessions")
                    nav.get_by_role("button",name="Session 2 —",exact=False).click()
                    page.get_by_role("button",name="Start this session",exact=True).click()
                    expect(page.locator("#message")).to_have_text("Workout entry saved locally.")
                    capture(page,"advanced-active-strength",w)
                    ctx.close()
                    # Render the actual account preview source, no auth requests.
                    ctx=browser.new_context(viewport={"width":w,"height":844});page=ctx.new_page()
                    directory=ROOT/"technical/app-integration";root="http://127.0.0.1:8765/"
                    def route(r):
                        u=r.request.url
                        if u==root+"account":return r.fulfill(content_type="text/html",body=(directory/"connected-account-preview.html.txt").read_text())
                        name=u.split("/")[-1]
                        if name in ("account-sync-transport.fixture.mjs","training-sync-contract.mjs") and u==root+name:return r.fulfill(content_type="text/javascript",body=(directory/name).read_text())
                        return r.abort()
                    ctx.route("**/*",route);page.goto(root+"account")
                    capture(page,"account-entry-fixture",w)
                    page.get_by_role("button",name="Continue as guest").click()
                    expect(page.get_by_role("heading",name="Train as a guest")).to_be_visible()
                    capture(page,"account-guest-fixture",w)
                    ctx.close()
                browser.close()
            assert journal.read(token)["version"]==before,"audit changed server records"
        finally:server.shutdown();server.server_close();thread.join(timeout=5)
    (OUT/"metrics.json").write_text(json.dumps(results,indent=2))
    print("BFIT_UX_SUMMARY "+json.dumps({"screens":len(results),"overflow":[[r["screen"],r["width"]] for r in results if r["scroll"]>r["viewport"]+1],"smallTargetScreens":sum(bool(r["smallControls"]) for r in results),"unnamedControlScreens":sum(bool(r["unnamedControls"]) for r in results),"releaseAdmission":False}),flush=True)
    assert len([r for r in results if r["screen"]!="public-guest-entry"])==20,"missing candidate measurements"
if __name__=="__main__":audit()
