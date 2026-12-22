"""Stage exact normal/recovery artifacts under the existing production host configuration.
Review mode is local-only; no credential, provider operation or automatic deployment.
Production admission is a separate protected owner action, not a package flag edit.
"""
import hashlib,json,os,pathlib,subprocess,sys
mode=sys.argv[1] if len(sys.argv)==2 else None
assert mode in ("normal","recovery")
# Reuse the complete exact-artifact verifier and reviewed guest Worker contract.
subprocess.run([sys.executable,"technical/combined-qualification/prepare-progress-review-host.py",mode],check=True)
out=pathlib.Path("local-beta-host")
config_path=out/"wrangler.jsonc";config=json.loads(config_path.read_text())
assert config["name"]=="bfit-progress-local-review"
assert config["assets"]=={"directory":"./assets","binding":"ASSETS","html_handling":"none","not_found_handling":"none","run_worker_first":["/bfit/api/*","/bfit/app/*"]}
assert config["compatibility_date"]=="2026-12-08" and config["preview_urls"] is False
config["name"]="bfit-app"
config["account_id"]="02a8df9eec3319ed55c6da346580efcf"
config_path.write_text(json.dumps(config,indent=2)+"\n")
review=json.loads((out/"host-layout-review.json").read_text())
assert review["mode"]==mode and review["releaseAdmission"] is False and review["deploy"] is False
seal=review["candidateSeal"];inv=out/"assets/bfit/app/app/package-inventory.json"
assert hashlib.sha256(inv.read_bytes()).hexdigest()==seal
assert json.loads(inv.read_bytes())["releaseAdmission"] is False
receipt={**review,"kind":"production-shaped-review-only","targetWorker":"bfit-app","targetOrigin":"https://bfit-app.trainwithbfit.workers.dev","previousProviderVersion":"df3320fd-0607-4939-add2-b6ba125b378b","preserveBindingNames":["ASSETS","BFIT_CUSTOMER_PUBLISHABLE_KEY","BFIT_PROXY_SECRET"],"requiredOwnerConfirmation":"DEPLOY-BFIT-GUEST-BETA","recoveryRequiresSeparateApproval":True,"automaticLegacyRollback":False,"physicalDeviceAcceptance":False}
(out/"production-layout-review.json").write_text(json.dumps(receipt,indent=2)+"\n")
print("BFIT_PROGRESS_PRODUCTION_LAYOUT_REVIEW "+json.dumps(receipt))
