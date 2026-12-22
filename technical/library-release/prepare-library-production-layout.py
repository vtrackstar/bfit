"""Stage production-shaped library layout for dry-run only. No provider writes."""
import hashlib, json, pathlib, shutil
root=pathlib.Path("local-beta-host")
config_path=root/"wrangler.jsonc"
config=json.loads(config_path.read_text())
receipt=json.loads((root/"host-layout-review.json").read_text())
assert receipt["target"]=="rehearsal"
assert receipt["releaseAdmission"] is False and receipt["deploy"] is False
assert receipt["candidateSeal"]=="192848349d68f7e70696ddbb384af80ad32b1e6775da74418e9be24ffe399cca"
assert receipt["parentSeal"]=="0e0f2291fdeb234b6e46ddb487737f01b29189709bd39d276667e4d19a3d12e6"
assert receipt["files"]==236 and receipt["offlineAssets"]==181
assert config["name"]=="bfit-host-rehearsal"
assert config["account_id"]=="02a8df9eec3319ed55c6da346580efcf"
assert config["compatibility_date"]=="2026-12-08" and config["preview_urls"] is False
assert config["assets"]=={"directory":"./assets","binding":"ASSETS","html_handling":"none","not_found_handling":"none","run_worker_first":["/bfit/api/*","/bfit/app/*"]}
inv=root/"assets/bfit/app/app/package-inventory.json"
assert hashlib.sha256(inv.read_bytes()).hexdigest()==receipt["candidateSeal"]
entries=json.loads(inv.read_text())["entries"]
assert len(entries)==236 and len({e["path"] for e in entries})==236
for e in entries:
    body=(root/"assets/bfit/app"/e["path"]).read_bytes()
    assert len(body)==e["bytes"] and hashlib.sha256(body).hexdigest()==e["sha256"]
config["name"]="bfit-app"
config_path.write_text(json.dumps(config,indent=2)+"\n")
receipt.update(kind="library-production-layout-review-only",targetWorker="bfit-app",targetOrigin="https://bfit-app.trainwithbfit.workers.dev",previousProviderVersion="b019ee97-33d7-449f-b55a-db23403d2f7e",preserveBindingNames=["ASSETS","BFIT_CUSTOMER_PUBLISHABLE_KEY","BFIT_PROXY_SECRET"],recoveryRequiresSeparateApproval=True,automaticLegacyRollback=False)
(root/"production-layout-review.json").write_text(json.dumps(receipt,indent=2)+"\n")
print("BFIT_LIBRARY_PRODUCTION_LAYOUT_REVIEW "+json.dumps(receipt))
