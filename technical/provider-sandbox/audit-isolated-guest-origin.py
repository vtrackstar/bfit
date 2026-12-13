"""Read-only exact guest origin inventory for the restricted QA host.

Do not replace any origin, regenerate manifests or write training records.
This isolates the review inputs for a distinct-origin app candidate.
"""
import hashlib,json
from pathlib import Path
root=Path("combined-guest-release2-source")
seal="c5d1194d4646b99fb7f651a41279e7bb481eacd30ca6d59e38d2c0dd4cfb2619"
old="https://bfit-app.trainwithbfit.workers.dev"
raw=(root/"app/package-inventory.json").read_bytes()
assert hashlib.sha256(raw).hexdigest()==seal
entries=json.loads(raw)["entries"]
assert len(entries)==173
observed=[]
for e in entries:
    p=root/e["path"];b=p.read_bytes()
    assert hashlib.sha256(b).hexdigest()==e["sha256"] and len(b)==e["bytes"]
    if p.suffix.lower() not in (".js",".mjs",".html",".json",".css",".webmanifest",".txt"):continue
    s=b.decode("utf-8")
    if old not in s and "bfit-app.trainwithbfit.workers.dev" not in s:continue
    refs=[]
    for number,line in enumerate(s.splitlines(),1):
        if "bfit-app.trainwithbfit.workers.dev" not in line:continue
        i=line.index("bfit-app.trainwithbfit.workers.dev")
        refs.append({"line":number,"context":line[max(0,i-180):i+220]})
    observed.append({"path":e["path"],"sha256":e["sha256"],"count":s.count(old),"references":refs})
assert any(x["path"]=="runtime/common-transaction.fixture.mjs" for x in observed)
worker=(root/"install-worker.js").read_text().splitlines()[0]
assert worker.startswith("const COHORT=") and worker.endswith(";")
cohort=json.loads(worker[len("const COHORT="):-1])
print("BFIT_GUEST_ORIGIN_INVENTORY "+json.dumps({"seal":seal,"files":observed,"offlineCohortKeys":sorted(cohort.keys()),"originBearingOfflineEntries":[x["path"] for x in cohort["entries"] if x["path"] in {v["path"] for v in observed}],"sourceUnchanged":True,"deploy":False}))
