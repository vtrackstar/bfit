"""CI-only direct invocation of the sealed native reviewer.

No browser-provided proof is accepted by this adapter. It deliberately does
not configure hosted credentials, a public endpoint, or production time.
"""
import os,json,subprocess,shutil
from pathlib import Path
from .customer_native_replay_review import strict,sha,ReviewHold

WORKER=Path(__file__).resolve().parents[1]/"provider-sandbox"/"customer-native-review-worker.fixture.mjs"

def create_fixture_worker(clock_ms):
    if os.environ.get("CI")!="true" or os.environ.get("BFIT_CUSTOMER_SUBSET_SOURCE")!="1" or type(clock_ms) is not int:
        raise ReviewHold("fixture review unavailable")
    node=shutil.which("node")
    root=os.environ.get("RUNNER_TEMP")
    if not node or not root or not Path(root).is_absolute():
        raise ReviewHold("fixture review unavailable")
    env={"CI":"true","BFIT_SERVER_NATIVE_REVIEW":"1","BFIT_CUSTOMER_SUBSET_SOURCE":"1",
         "BFIT_TRUSTED_REVIEW_CLOCK_MS":str(clock_ms),"RUNNER_TEMP":root}
    def invoke(packet):
        try:
            wire=json.dumps(packet,ensure_ascii=False,separators=(",",":"),allow_nan=False).encode("utf-8")
            if len(wire)>9000000:raise ReviewHold("review held")
            result=subprocess.run([node,str(WORKER)],input=wire,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,env=env,timeout=8,check=True)
            if len(result.stdout)>1048576:raise ReviewHold("review held")
            return strict(result.stdout.decode("utf-8"))
        except Exception:
            raise ReviewHold("review held") from None
    def source(subject,source_raw):
        return invoke({"operation":"source","subject":subject,"snapshot":strict(source_raw)})
    def transition(evidence,source_raw):
        try:
            e=strict(evidence)
            out=invoke({"operation":"transition","subject":e["subject"],"snapshot":strict(source_raw),"transition":e})
            return out=={"status":"transition-reviewed","evidenceDigest":sha(evidence),"releaseAdmission":False} and out["releaseAdmission"] is False
        except Exception:return False
    return source,transition
