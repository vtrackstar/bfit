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
coverage=[]
remote_mutations=[]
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
        ctx=browser.new_context(viewport={"width":w,"height":844},timezone_id="America/New_York",service_workers="block")
        def route(r):
            if r.request.method not in ("GET","HEAD"):
                remote_mutations.append(r.request.method);return r.abort()
            return r.continue_() if urlparse(r.request.url).netloc==urlparse(BASE).netloc else r.abort()
        ctx.route("**/*",route)
        p=ctx.new_page()
        failures=[]
        p.on("pageerror",lambda e:failures.append({"type":"pageerror","message":str(e)[:250]}))
        p.on("response",lambda r:failures.append({"type":"http","path":urlparse(r.url).path,"status":r.status}) if r.status>=400 and urlparse(r.url).netloc==urlparse(BASE).netloc else None)
        p.on("requestfailed",lambda r:failures.append({"type":"request","path":urlparse(r.url).path,"failure":r.failure}) if urlparse(r.url).netloc==urlparse(BASE).netloc else None)
        response=p.goto(HOME,wait_until="domcontentloaded");assert response and response.ok
        p.get_by_role("heading",name="Welcome to BFit").wait_for(timeout=15000)
        record(p,"welcome",w)
        # Fresh fictional browser only; this is the real user's explicit admission.
        # Never do this on a returning user's device or replace a real record.
        choice=p.get_by_label("I have no known previous BFit training records to move or recover. This is a fresh start.",exact=True)
        start=p.get_by_role("button",name="Start saving workouts on this device",exact=True)
        try:start.wait_for(timeout=8000)
        except Exception:
            p.get_by_role("button",name="View today",exact=True).click()
            try:start.wait_for(timeout=8000)
            except Exception:pass
        record(p,"setup-before-admission",w)
        # Do not invent a hidden route or programmatically initialize the database.
        # If the live beta no longer exposes explicit setup, retain evidence and hold.
        if not choice.is_visible():
            print("BFIT_NAV_HOLD current-clock explicit setup not visible: "+p.locator("body").inner_text()[:4000],flush=True)
            print("BFIT_NAV_DIAGNOSTICS "+json.dumps({"width":w,"failures":failures[:30]}),flush=True)
            if w==390:
                # Reproduce old fixture clock in a NEW isolated context, no actual
                # record admission in diagnostic, never count it as a current pass.
                old=browser.new_context(viewport={"width":390,"height":844},timezone_id="America/New_York",service_workers="block")
                old.route("**/*",route)
                q=old.new_page();q.clock.install(time=__import__("datetime").datetime(2026,12,7,23,tzinfo=__import__("datetime").timezone.utc))
                q.goto(HOME,wait_until="domcontentloaded")
                try:q.get_by_role("button",name="Start saving workouts on this device",exact=True).wait_for(timeout=8000)
                except Exception:pass
                print("BFIT_NAV_HISTORICAL_CLOCK_DIAGNOSTIC "+json.dumps({"setupVisible":q.get_by_role("button",name="Start saving workouts on this device",exact=True).is_visible(),"text":q.locator("body").inner_text()[:4000]}),flush=True)
                record(q,"historical-clock-diagnostic",w);old.close()
            p.locator("nav").get_by_text("Train",exact=True).click()
            p.wait_for_timeout(300)
            record(p,"train-admission-hold",w)
            print("BFIT_NAV_HOLD train text: "+p.locator("body").inner_text()[:4000],flush=True)
            coverage.append({"width":w,"discovered":0,"missing":list(FAMILIES)})
            ctx.close();continue
        choice.wait_for(timeout=15000)
        assert start.is_disabled()
        record(p,"train-before-admission",w)
        choice.check();assert start.is_enabled();start.click()
        p.get_by_role("link",name="Open Your First Push-Up",exact=True).wait_for(timeout=15000)
        record(p,"train-after-admission",w)
        admitted=inventory(p)
        all_links={l["url"]:l["label"] for l in admitted["links"] if l["url"].startswith(BASE)}
        for dest in ("Home","Train","Learn","More"):
            p.goto(HOME,wait_until="domcontentloaded")
            nav=p.locator("nav").get_by_text(dest,exact=True)
            if nav.count()!=1:
                print("BFIT_NAV_HOLD "+dest+" not uniquely found",flush=True);continue
            nav.click();p.wait_for_timeout(500)
            data=record(p,dest.lower(),w)
            for l in data["links"]:
                if l["url"].startswith(BASE):all_links[l["url"]]=l["label"]
        # Progress must remain discoverable via the public Home or More action.
        p.goto(HOME,wait_until="domcontentloaded")
        progress=p.get_by_role("button",name="View my progress",exact=True)
        progress.first.wait_for(timeout=15000);progress.first.click();p.wait_for_timeout(400)
        record(p,"progress",w)
        # Navigate only routes actually discovered by the ordinary user path.
        found={}
        for family,needle in FAMILIES.items():
            candidates=[(u,l) for u,l in all_links.items() if needle in u.lower() or family.lower() in l.lower()]
            # Prefer actual workout paths, not educational example weeks or same-page anchors.
            candidates.sort(key=lambda x:(not x[1].lower().startswith("open "), "example-week" in x[0], "#" in x[0]))
            found[family]=[{"label":l,"url":u} for u,l in candidates[:6]]
        print("BFIT_NAV_FAMILY_DISCOVERY "+json.dumps({"width":w,"found":found}),flush=True)
        coverage.append({"width":w,"discovered":sum(bool(v) for v in found.values()),"missing":[k for k,v in found.items() if not v]})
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
print("BFIT_NAV_AUDIT_COMPLETE "+json.dumps({"screens":len(results),"overflow":[[x["screen"],x["viewport"]] for x in results if x["scroll"]>x["width"]+1],"coverage":coverage,"remoteWrites":False,"blockedRemoteMutationAttempts":len(remote_mutations),"releaseAdmission":False}),flush=True)
assert not remote_mutations,"unexpected remote mutation request"
assert all(x["discovered"]==9 for x in coverage),"family discovery needs review"
