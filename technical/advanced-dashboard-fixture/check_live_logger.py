"""Loopback-only integration harness; reuse existing logger writer, no new write endpoint."""
import sys,tempfile,threading,secrets,json,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT))
pinned=Path(sys.argv[1]).resolve()/"technical/advanced-tracking"
sys.path.insert(0,str(pinned))
from durable_workspace_server_fixture import create_server,SCOPE,DAY
from workspace_journal_fixture import run_bridge
from technical.backend.advanced_shared_period_fixture import period
from technical.backend.advanced_shared_progression_fixture import trends
from technical.backend.advanced_shared_recovery_trends_fixture import recovery_trends
from technical.backend.advanced_shared_workout_view_fixture import workout_view
from technical.backend.nine_family_server_preflight import raw_digest
UI=Path(__file__).resolve().parent

def data(journal,token):
    snap=journal.read(token)
    anchor=dict(format=1,scope=SCOPE,generation=1,revision=snap["version"],native=[],advanced=snap["commands"])
    head=dict(scope=SCOPE,generation=1,revision=snap["version"],digest=raw_digest(anchor))
    account=dict(scope=SCOPE,generation=1,identityRevision=1,verified=True,sessionActive=True,lifecycle="active")
    args=dict(trusted_head=head,trusted_chain=dict(anchorDigest=head["digest"],eventDigests=[]),trusted_account=account,fictional=True,replay=lambda s,h:run_bridge(s,h))
    return dict(format=1,recovery={str(n):recovery_trends(anchor,[],**args,end_date="2027-09-07",days=n) for n in (7,28)},workout=workout_view(anchor,[],**args,date=DAY,replay_day=lambda s,h,d:run_bridge(s,h,read_date=d)),periods={str(n):period(anchor,[],**args,end_date="2027-09-07",days=n) for n in (7,28)},trends={str(n):trends(anchor,[],**args,end_date="2027-09-07",days=n) for n in (7,28)})

def run():
    with tempfile.TemporaryDirectory() as tmp:
        server,journal,token=create_server(Path(tmp)/"shared.sqlite",fictional=True)
        original=server.RequestHandlerClass
        nonce=secrets.token_hex(32)
        html=(UI/"index.html").read_text()
        css=re.search(r"<style>(.*?)</style>",html,re.S).group(1)
        html=re.sub(r"<style>.*?</style>",'<link rel="stylesheet" href="./dashboard.css">',html,flags=re.S)
        html=html.replace("</head>",f'<meta name="overview-nonce" content="{nonce}"></head>') .replace('<p id="status"','<p><a href="/">Open workout logger</a></p><p id="status"')
        class Handler(original):
            def reply(self,status,body,kind="application/json"):
                if self.path=="/" and status==200 and isinstance(body,bytes) and kind.startswith("text/html"):
                    body=body.replace(b'<nav id="nav"',b'<a href="/overview/">Training overview</a><nav id="nav"',1)
                return super().reply(status,body,kind)
            def do_GET(self):
                if not self.path.startswith("/overview/"):return super().do_GET()
                if not self.host_ok() or not self.server.fixture_network_available:return self.reply(403,{"status":"unavailable"})
                if self.path=="/overview/":return self.reply(200,html.encode(),"text/html; charset=utf-8")
                if self.path=="/overview/dashboard.css":return self.reply(200,css.encode(),"text/css")
                if self.path=="/overview/dashboard.mjs":return self.reply(200,(UI/"dashboard.mjs").read_bytes(),"text/javascript")
                if self.path=="/overview/qualification-data.json" and secrets.compare_digest(self.headers.get("X-Overview-Nonce",""),nonce):
                    try:return self.reply(200,data(journal,token))
                    except (PermissionError,ValueError):return self.reply(403,{"status":"unavailable"})
                return self.reply(403,{"status":"unavailable"})
        server.RequestHandlerClass=Handler
        threading.Thread(target=server.serve_forever,daemon=True).start()
        url=f"http://127.0.0.1:{server.server_port}"
        try:
            with sync_playwright() as p:
                browser=p.chromium.launch()
                context=browser.new_context(viewport={"width":390,"height":844})
                page=context.new_page()
                def ready():expect(page.locator("#message")).to_have_text("Saved records loaded.",timeout=15000)
                def saved():expect(page.locator("#message")).to_have_text("Saved to local test database.",timeout=15000)
                def click(name):page.get_by_role("button",name=name,exact=True).click()
                page.goto(url+"/overview/")
                page.locator("#dashboard").wait_for(state="visible")
                assert page.request.get(url+"/overview/qualification-data.json").status==403
                assert "Completed sessions\n0" in page.locator("#metrics").inner_text()
                page.get_by_role("link",name="Open workout logger").click();ready()
                click("Open workout");click("Start workout");saved()
                page.get_by_label("Repetitions",exact=True).fill("5")
                page.get_by_label("Load (kg)",exact=True).fill("60")
                click("Save unfinished entry");saved()
                assert len(journal.report(token,date=DAY)["drafts"])==1
                page.get_by_role("link",name="Training overview").click()
                page.locator("#dashboard").wait_for(state="visible")
                assert "Recorded attempts\n0" in page.locator("#metrics").inner_text()
                page.get_by_role("link",name="Open workout logger").click();ready();click("Open workout")
                expect(page.get_by_label("Repetitions",exact=True)).to_have_value("5")
                click("Record result");saved()
                click("Next step")
                page.get_by_label("Repetitions",exact=True).fill("5")
                page.get_by_label("Load (kg)",exact=True).fill("61")
                click("Record result");saved();click("Finish completed");saved()
                version=journal.read(token)["version"]
                page.get_by_role("link",name="Training overview").click()
                page.locator("#dashboard").wait_for(state="visible")
                assert "Completed sessions\n1" in page.locator("#metrics").inner_text()
                assert "Recorded attempts\n2" in page.locator("#metrics").inner_text()
                assert "confirmed revision "+str(version) in page.locator("#dates").inner_text()
                page.reload();page.locator("#dashboard").wait_for(state="visible")
                assert journal.read(token)["version"]==version
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
                # Independent second assigned date. Reuse the existing logger and offline store.
                next_day="2027-09-03"
                def add(kind,**fields):
                    v=journal.read(token)["version"]
                    r=journal.append(token,dict(id="fixture-offline-seed-"+str(v),epoch=1,expectedVersion=v,type=kind,**fields))
                    assert r["status"]=="applied"
                add("copy-days",dates=[DAY],offset=2)
                add("review-day",date=next_day,resolutions=[])
                line=journal.report(token,date=next_day)["day"]["source"]["review"]["candidate"]["sessions"][0]["blocks"][0]["lines"][0]
                add("assign-day",date=next_day,confirmed=True,rows=[dict(draftLineId=line["id"],exercise="fixture-squat",role="develop",quality="strength",basis="total",confirmed=True,setup=dict(sourceExercise="squat",equipment="fixture-barbell",target="fixture-quads",setType="working",loadConvention="total-external"))])
                page.get_by_role("button",name="Refresh training overview").click()
                page.locator("#dashboard").wait_for(state="visible")
                assert "Completed sessions\n1" in page.locator("#metrics").inner_text()
                traveler=page.context.new_page()
                traveler.goto(url);expect(traveler.locator("#message")).to_have_text("Saved records loaded.",timeout=15000)
                traveler.get_by_label("Sample date").select_option(next_day)
                expect(traveler.locator("#message")).to_have_text("Saved records loaded.",timeout=15000)
                def tc(name):traveler.get_by_role("button",name=name,exact=True).click()
                tc("Prepare offline opening")
                expect(traveler.locator("#shell-status")).to_have_text("Offline opening prepared on this browser.",timeout=20000)
                tc("Download session for offline logging")
                expect(traveler.get_by_text("Downloaded workout — offline logging")).to_be_visible()
                v=journal.read(token)["version"]
                server.fixture_network_available=False
                page.context.set_offline(True)
                expect(page.locator("#status")).to_contain_text("Training overview requires a connection")
                assert page.locator("#dashboard").is_hidden() and page.locator("#metrics").inner_text()==""
                traveler.reload()
                expect(traveler.get_by_text("Downloaded workout — offline logging")).to_be_visible(timeout=15000)
                tc("Start downloaded workout")
                for n,load in [(1,"62"),(2,"63")]:
                    traveler.get_by_label("Offline reps "+str(n),exact=True).fill("5")
                    traveler.get_by_label("Offline load "+str(n),exact=True).fill(load)
                    tc("Save offline result "+str(n))
                    expect(traveler.locator("#offline-batch-count")).to_contain_text(str(n)+" of 2 bouts recorded locally")
                tc("Finish offline completed")
                expect(traveler.locator("#message")).to_have_text("Completion saved locally.")
                assert journal.read(token)["version"]==v
                assert page.locator("#dashboard").is_hidden()
                cached=traveler.evaluate("""async()=>{const out=[];for(const k of await caches.keys()){for(const r of await (await caches.open(k)).keys())out.push(new URL(r.url).pathname);}return out;}""")
                assert not any(x.startswith("/overview/") or x.startswith("/fixture/") for x in cached)
                server.fixture_network_available=True
                page.context.set_offline(False)
                expect(page.locator("#status")).to_contain_text("Connection restored.")
                # Before synchronization, the refreshed confirmed overview must still show only session one.
                page.get_by_role("button",name="Refresh training overview").click()
                page.locator("#dashboard").wait_for(state="visible")
                assert "Completed sessions\n1" in page.locator("#metrics").inner_text()
                assert "Recorded attempts\n2" in page.locator("#metrics").inner_text()
                # A separate browser storage partition must only see committed
                # journal state, even while the first has unsent local entries.
                reader=browser.new_context(viewport={"width":360,"height":780})
                other=reader.new_page()
                other.goto(url+"/overview/")
                other.locator("#dashboard").wait_for(state="visible")
                assert "Completed sessions\n1" in other.locator("#metrics").inner_text()
                assert "Recorded attempts\n2" in other.locator("#metrics").inner_text()
                assert journal.read(token)["version"]==v
                reader.set_offline(True)
                expect(other.locator("#status")).to_contain_text("Training overview requires a connection")
                tc("Reconnect and reopen")
                expect(traveler.get_by_role("button",name="Confirm and synchronize offline workout")).to_be_visible(timeout=15000)
                tc("Confirm and synchronize offline workout")
                expect(traveler.locator("#message")).to_have_text("Offline workout synchronized.",timeout=15000)
                after=journal.read(token)["version"]
                assert after==v+4
                page.get_by_role("button",name="Refresh training overview").click()
                page.locator("#dashboard").wait_for(state="visible")
                assert "Completed sessions\n2" in page.locator("#metrics").inner_text()
                assert "Recorded attempts\n4" in page.locator("#metrics").inner_text()
                assert "confirmed revision "+str(after) in page.locator("#dates").inner_text()
                assert journal.read(token)["version"]==after
                reader.set_offline(False)
                expect(other.locator("#status")).to_contain_text("Connection restored.")
                other.get_by_role("button",name="Refresh training overview").click()
                other.locator("#dashboard").wait_for(state="visible")
                assert other.locator("#metrics").inner_text()==page.locator("#metrics").inner_text()
                assert "confirmed revision "+str(after) in other.locator("#dates").inner_text()
                other.reload()
                other.locator("#dashboard").wait_for(state="visible")
                assert "Recorded attempts\n4" in other.locator("#metrics").inner_text()
                assert journal.read(token)["version"]==after
                reader.close()
                print("BFIT_INDEPENDENT_OVERVIEW_PASS; offline reader catches up without duplicate writes")
                traveler.close()
                context.close()
                browser.close()
        finally:server.shutdown();server.server_close()
    print("Existing durable logger + live read-only dashboard: same journal, draft excluded, confirmed completion visible after navigation and reload, nonce gate, no extra writes; offline capture, private overview cleared, no private cache, confirmed totals after reconnect and sync")
if __name__=="__main__":run()
