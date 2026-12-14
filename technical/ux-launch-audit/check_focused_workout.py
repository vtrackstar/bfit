"""Exercise template-aware optional fields and durable draft/replay on the isolated variant."""
import os,sys,tempfile,threading,json
from pathlib import Path
from build_focused_workout import build
from playwright.sync_api import sync_playwright,expect
with tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp);variant=root/"runtime";build(variant)
    sys.path.insert(0,str(variant))
    from durable_workspace_server_fixture import create_server
    from check_expanded_athletic_offline_browser import seed,DATE
    server,journal,token=create_server(root/"ux.sqlite",fictional=True)
    seed(journal,token);version=journal.read(token)["version"]
    thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
    try:
        with sync_playwright() as p:
            engine=os.environ.get("BFIT_BROWSER","chromium");browser=getattr(p,engine).launch()
            ctx=browser.new_context(viewport={"width":390,"height":844});page=ctx.new_page()
            click=lambda name:page.get_by_role("button",name=name,exact=True).click()
            message=lambda value:expect(page.locator("#message")).to_have_text(value,timeout=20000)
            page.goto(f"http://127.0.0.1:{server.server_port}/");message("Saved records loaded.")
            click("Prepare offline opening");expect(page.locator("#shell-status")).to_have_text("Offline opening prepared on this browser.")
            page.get_by_label("Sample date").select_option(DATE);message("Saved records loaded.")
            click("Download training day for offline logging")
            def choose_session(i):
                overview=page.locator(".focused-day-overview")
                if overview.get_attribute("open") is None:overview.locator(":scope > summary").click()
                page.get_by_role("group",name="Downloaded training sessions").get_by_role("button",name=f"Session {i} —",exact=False).click()
            choose_session(2)
            click("Start this session");message("Workout entry saved locally.")
            overview=page.locator(".focused-day-overview")
            assert overview.get_attribute("open") is None
            assert not page.get_by_role("group",name="Downloaded training sessions").is_visible()
            assert page.get_by_role("button",name="Pause this session",exact=True).is_visible()
            assert page.get_by_role("button",name="Pause training day",exact=True).is_visible()
            counter=page.locator("#complex-command-count").inner_text()
            overview.locator(":scope > summary").click()
            assert page.get_by_role("group",name="Downloaded training sessions").is_visible()
            overview.locator(":scope > summary").click()
            assert page.locator("#complex-command-count").inner_text()==counter
            assert journal.read(token)["version"]==version
            steps=page.locator(".complex-workout-step")
            assert steps.count()>1 and steps.locator(":scope[open]").count()==1
            assert page.get_by_label("Complex reps 1",exact=True).is_visible()
            assert not page.get_by_label("Complex reps 2",exact=True).is_visible()
            form=page.get_by_role("form",name="Result for step 1")
            optional=form.locator(".focused-advanced")
            assert optional.count()==1 and optional.get_attribute("open") is None
            assert not page.get_by_label("Complex rpe 1",exact=True).is_visible()
            assert page.get_by_label("Complex strength_direct_set 1",exact=True).is_visible()
            optional.locator("summary").focus();page.keyboard.press("Enter")
            expect(page.get_by_label("Complex rpe 1",exact=True)).to_be_visible()
            page.get_by_label("Complex reps 1",exact=True).fill("8")
            page.get_by_label("Complex rpe 1",exact=True).fill("7")
            optional.get_by_role("button",name="Show advanced options by default",exact=True).click()
            assert page.evaluate("localStorage.getItem('bfit-fixture-ux-advanced-v1:strength')")== "open"
            expect(page.get_by_label("Complex rpe 1",exact=True)).to_have_value("7")
            optional.locator("summary").click()
            assert not page.get_by_label("Complex rpe 1",exact=True).is_visible()
            # Cancel a session switch while unsaved inputs exist, even when hidden.
            page.once("dialog",lambda d:d.dismiss())
            choose_session(1)
            expect(page.get_by_label("Complex reps 1",exact=True)).to_have_value("8")
            expect(page.get_by_label("Complex rpe 1",exact=True)).to_have_value("7")
            click("Save unfinished entry 1");message("Unfinished entry saved locally.")
            choose_session(1)
            choose_session(2)
            expect(page.get_by_label("Complex reps 1",exact=True)).to_have_value("8")
            page.reload();nav=page.get_by_role("group",name="Downloaded training sessions")
            choose_session(2)
            expect(page.get_by_label("Complex reps 1",exact=True)).to_have_value("8")
            expect(page.get_by_label("Complex rpe 1",exact=True)).to_have_value("7")
            assert page.get_by_label("Complex rpe 1",exact=True).is_visible()
            if engine=="webkit":server.fixture_service_unavailable=True
            else:server.fixture_network_available=False;ctx.set_offline(True)
            page.reload();nav=page.get_by_role("group",name="Downloaded training sessions")
            choose_session(2)
            expect(page.get_by_label("Complex rpe 1",exact=True)).to_have_value("7")
            page.get_by_label("Complex strength_direct_set 1",exact=True).fill("1")
            click("Save complex result 1");message("Workout entry saved locally.")
            assert page.get_by_label("Complex reps 2",exact=True).is_visible()
            next_form=page.get_by_role("form",name="Result for step 2")
            assert next_form.locator(".focused-advanced").get_attribute("open") is not None
            # Reset only the display preference, never the result/draft.
            next_form.get_by_role("button",name="Reset to recommended defaults",exact=True).click()
            assert page.evaluate("localStorage.getItem('bfit-fixture-ux-advanced-v1:strength')") is None
            assert next_form.locator(".focused-advanced").get_attribute("open") is not None
            nav=page.get_by_role("group",name="Downloaded training sessions")
            choose_session(1)
            # Other workout types do not inherit a strength preference.
            assert page.evaluate("localStorage.getItem('bfit-fixture-ux-advanced-v1:sprint')") is None
            choose_session(2)
            assert page.get_by_role("form",name="Result for step 2").locator(".focused-advanced").get_attribute("open") is None
            assert journal.read(token)["version"]==version
            for width in (320,390,768,1366):
                page.set_viewport_size({"width":width,"height":844})
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            page.set_viewport_size({"width":390,"height":844})
            metrics=page.evaluate("""()=>({visible:[...document.querySelectorAll('button,input,select,summary')].filter(e=>e.checkVisibility()).length,height:document.documentElement.scrollHeight})""")
            out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
            page.screenshot(path=str(out/(engine+"-focused-strength.png")),full_page=True)
            server.fixture_network_available=True;server.fixture_service_unavailable=False
            if engine!="webkit":ctx.set_offline(False)
            click("Reconnect and reopen")
            click("Confirm and synchronize training day");message("Training day synchronized.")
            report=journal.report(token,date=DATE)
            assert journal.read(token)["version"]==version+2
            assert len(report["ledger"]["attemptHeads"])==1
            # Presentation preferences never become recorded measurements.
            assert any(c.get("type")=="record" and c.get("values",{}).get("rpe")==7 for c in journal.read(token)["commands"])
            print("FOCUSED_WORKOUT_UX_PASS "+json.dumps({"engine":engine,"metrics":metrics,"draftRecovered":True,"displayPreferenceReset":True,"unsavedSwitchGuard":True,"replay":True,"releaseAdmission":False}))
            ctx.close();browser.close()
    finally:
        server.fixture_network_available=True;server.fixture_service_unavailable=False
        server.shutdown();server.server_close();thread.join(timeout=5)
