"""Create an exact production-shaped review config; never deploy or change the live Worker."""
import hashlib,json,pathlib,sys
root=pathlib.Path(sys.argv[1])
review=json.loads((root/"layout-review.json").read_text())
assert review["localLayoutStaged"] is True and review["releaseAdmission"] is False and review["deploy"] is False
assert review["expectedLiveVersion"]=="eb85fb3b-dfa8-4a19-b56a-7290f9efb20d"
sha=lambda b:hashlib.sha256(b).hexdigest()
expected_routing=["/bfit/api","/bfit/api/*","/bfit/app/nutrition","/bfit/app/nutrition/*"]
assert review["routing"]==expected_routing
for folder,key,count,seal in [("normal","normal",241,"059a0aa5387757deaaba33940a3e387dd977111fa4aeb6ff17544665ac91a782"),("reference-v22","reference",236,"192848349d68f7e70696ddbb384af80ad32b1e6775da74418e9be24ffe399cca")]:
    path=root/folder
    pin=review[key]
    assert pin["seal"]==seal and pin["files"]==count
    assert sha((path/"assets/bfit/app/app/package-inventory.json").read_bytes())==seal
    assert sha((path/"worker.mjs").read_bytes())==pin["workerHash"]=="ee7d9e8f0c7a34f6f3d68019610bd20fb1b156cc9593c7a6c5781332203b332b"
    assert sha((path/"assets/_headers").read_bytes())==pin["headersHash"]=="d715446a1f37507d7216239ac8d8403b5e14bad0c3fb0a068473f3f9af18e744"
    raw=(path/"wrangler.jsonc").read_bytes()
    assert sha(raw)==pin["localConfigHash"]=="5764f6cebcb4ed2ffcfaecc6823ec024ba2b49757daad45bb52aede840bcd547"
    local=json.loads(raw)
    assert local["name"]=="bfit-personal-local-layout-review" and local["workers_dev"] is False and "account_id" not in local
    assert local["assets"]["run_worker_first"]==expected_routing and local["observability"]==review["observability"]
    config={**local,"name":"bfit-app","account_id":"02a8df9eec3319ed55c6da346580efcf","workers_dev":True}
    config_bytes=(json.dumps(config,indent=2)+"\n").encode()
    (path/"wrangler.production-review.jsonc").write_bytes(config_bytes)
    receipt={"kind":"personal-successor-production-shaped-review-only","mode":folder,"candidateSeal":seal,"files":count,"offlineFiles":pin["offlineFiles"],"expectedBaselineVersion":review["expectedLiveVersion"],"configHash":sha(config_bytes),"workerHash":pin["workerHash"],"headersHash":pin["headersHash"],"releaseAdmission":False,"deploy":False,"recoveryAuthorized":False}
    (path/"production-layout-review.json").write_text(json.dumps(receipt,indent=2)+"\n")
    print("BFIT_PERSONAL_PRODUCTION_SHAPED_REVIEW",json.dumps(receipt))
