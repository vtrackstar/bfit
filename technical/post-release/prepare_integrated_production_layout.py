"""Stage production-shaped integrated guest layout for review only.
This script cannot deploy. It uses the exact independently qualified assets.
"""
import hashlib,json,pathlib,subprocess,sys
assert len(sys.argv)==2 and sys.argv[1] in ("normal","recovery")
mode=sys.argv[1]
subprocess.run([sys.executable,"technical/post-release/prepare_integrated_restore_host.py",mode],check=True)
out=pathlib.Path("local-beta-host")
config_path=out/"wrangler.jsonc"
config=json.loads(config_path.read_text())
assert config["name"]=="bfit-integrated-local-review"
assert config["compatibility_date"]=="2026-12-08" and config["preview_urls"] is False
assert config["assets"]=={"directory":"./assets","binding":"ASSETS","html_handling":"none","not_found_handling":"none","run_worker_first":["/bfit/api/*","/bfit/app/*"]}
config["name"]="bfit-app"
config["account_id"]="02a8df9eec3319ed55c6da346580efcf"
config_path.write_text(json.dumps(config,indent=2)+"\n")
receipt=json.loads((out/"host-layout-review.json").read_text())
assert receipt["mode"]==mode and receipt["releaseAdmission"] is False and receipt["deploy"] is False
assert hashlib.sha256((out/"assets/bfit/app/app/package-inventory.json").read_bytes()).hexdigest()==receipt["candidateSeal"]
receipt.update(kind="integrated-production-layout-review-only",targetWorker="bfit-app",targetOrigin="https://bfit-app.trainwithbfit.workers.dev",previousProviderVersion="461fe12e-48a2-42af-b917-86d71adf320b",preserveBindingNames=["ASSETS","BFIT_CUSTOMER_PUBLISHABLE_KEY","BFIT_PROXY_SECRET"],requiredOwnerConfirmation="DEPLOY-BFIT-GUEST-BETA" if mode=="normal" else "RECOVER-BFIT-GUEST-BETA",recoveryRequiresSeparateApproval=True,automaticLegacyRollback=False)
(out/"production-layout-review.json").write_text(json.dumps(receipt,indent=2)+"\n")
print("BFIT_INTEGRATED_PRODUCTION_LAYOUT_REVIEW "+json.dumps(receipt))
