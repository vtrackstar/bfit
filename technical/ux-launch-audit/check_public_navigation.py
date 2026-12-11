"""Read-only live public navigation audit. No real customer state or remote writes."""
import json,sys
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
OUT=Path(sys.argv[1]);OUT.mkdir(parents=True,exist_ok=True)
BASE="https://bfit-app.trainwithbfit.workers.dev/bfit/app/"
HOME=BASE+"app/index.html"
FAMILIES={
 "Push-Up": "first-push", "Pull-Up":"first-pull", "Pistol Squat":"pistol", "5K":"5k",
 "Glutes":"build-your-glutes","Mobility":"build-your-mobility","Conditioning":"build-your-conditioning",
 "Weekend Warrior":"weekend-warrior","Keep Moving 50+":"50-plus"}
results=[]
def inventory(p):
    return p.evaluate("""()=>({heading:[...document.querySelectorAll('h1')].filter(e=>e.getClientRects().length).map(e=>e.innerText),
    width:innerWidth,scroll:document.documentElement.scrollWidth,
    nav:[...document.querySelectorAll('nav')].filter(e=>e.getClientRects().length).map(e=>e.innerText),
    links:[...document.querySelectorAll('a[href]')].filter(e=>e.getClientRects().length).map(e=>({label:e.innerText.trim(),url:e.href})),
    buttons:[...document.querySelectorAll('button')].filter(e=>e.getClientRects().length&&!e.disabled).map(e=>e.innerText.trim())})""")
def record(p,label,w):
    r=inventory(p);r.update(screen=label,viewport=w)
    results.append(r);print("BFIT_NAV "+json.dumps(r,ensure_ascii=True),flush=True)
    p.screenshot(path=str(OUT/(label+"-"+str(w)+".png")),full_page=True,animations="disabled")
    return r
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    for w in (320,390,768,1366):
        ctx=browser.new_context(viewport={"width":w,"height":844},service_workers="block")
        ctx.route("**/*",lambda r:r.continue_() if r.request.method in ("GET","HEAD") and urlparse(r.request.url).netloc==urlparse(BASE).netloc else r.abort())
        p=ctx.new_page();response=p.goto(HOME,wait_until="domcontentloaded");assert response and response.ok
        p.get_by_role("heading",name="Welcome to BFit").wait_for(timeout=15000)
        record(p,"welcome",w)
        all_links={}
        for dest in ("Train","Learn","More"):
            p.goto(HOME,wait_until="domcontentloaded")
            nav=p.locator("nav").get_by_text(dest,exact=True)
            if nav.count()!=1:
                print("BFIT_NAV_HOLD "+dest+" not uniquely found",flush=True);continue
            nav.click();p.wait_for_timeout(500)
            data=record(p,dest.lower(),w)
            for l in data["links"]:
                if l["url"].startswith(BASE):all_links[l["url"]]=l["label"]
        # Navigate only routes actually discovered by the ordinary user path.
        found={}
        for family,needle in FAMILIES.items():
            candidates=[(u,l) for u,l in all_links.items() if needle in u.lower() or family.lower() in l.lower()]
            found[family]=[{"label":l,"url":u} for u,l in candidates[:6]]
        print("BFIT_NAV_FAMILY_DISCOVERY "+json.dumps({"width":w,"found":found}),flush=True)
        if w==390:
            for index,(family,choices) in enumerate(found.items()):
                if not choices:continue
                u=choices[0]["url"]
                try:
                    resp=p.goto(u,wait_until="domcontentloaded",timeout=15000)
                    if not resp or not resp.ok:raise ValueError("route failed")
                    p.locator("body").wait_for();p.wait_for_timeout(400)
                    record(p,"family-"+str(index),w)
                except Exception as e:print("BFIT_NAV_HOLD "+family+" "+type(e).__name__,flush=True)
        ctx.close()
    browser.close()
(OUT/"navigation.json").write_text(json.dumps(results,indent=2))
print("BFIT_NAV_AUDIT_COMPLETE "+json.dumps({"screens":len(results),"overflow":[[x["screen"],x["viewport"]] for x in results if x["scroll"]>x["width"]+1],"remoteWrites":False,"releaseAdmission":False}),flush=True)
