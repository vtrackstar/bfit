import copy,json,subprocess,unittest
from .nine_family_server_preflight import snapshot_digest,candidate_digest,preflight
S="fixture-account-a";T="fixture-tenant-a";I="fixture-intent"
BASE={"subject":S,"revision":1,"quarantined":False,"rows":[["bfit-weekend-warrior-v1",'{"logs":{}}'],["bfit-50plus-v1",'{"reviews":{"1":{"note":"Café 😀\\n日本語"}}}']]}
class PreflightTests(unittest.TestCase):
    def setup_case(self):
        base=copy.deepcopy(BASE);local=copy.deepcopy(base);remote=copy.deepcopy(base);local["revision"]=2
        local["rows"][1][1]='{"reviews":{"1":{"note":"Café 😀\\n日本語"},"2":{"rating":"4"}}}'
        candidate=copy.deepcopy(local["rows"])
        b={"subject":S,"tenant":T,"epoch":2,"intent":I,"scope":"self-training-records","baseRevision":1,"localRevision":2,"remoteRevision":1,"baseDigest":snapshot_digest(base,S),"localDigest":snapshot_digest(local,S),"remoteDigest":snapshot_digest(remote,S),"candidateDigest":candidate_digest(S,candidate),"recordCount":2}
        receipt={k:v for k,v in b.items() if k not in ("scope","recordCount")}|{"state":"open","controlRevision":3}
        return dict(binding=b,trusted_identity={"subject":S,"tenant":T,"epoch":2,"verified":True,"fresh":True,"sessionActive":True},trusted_receipt=receipt,trusted_control={"state":"not-paused","revision":3},trusted_review={"binding":copy.deepcopy(b),"nativeValid":True,"observedHistoryPreserved":True,"safetyClear":True,"attemptAbsent":True},base=base,local=local,remote=remote,candidate=candidate,fictional=True)
    def test_good_no_authority(self):
        q=preflight(**self.setup_case());self.assertEqual(q["status"],"transaction-preflight-reviewed");self.assertFalse(q["uploadAuthorized"]);self.assertFalse(q["applyAuthorized"])
    def test_denials(self):
        edits=[lambda q:q.update(fictional=False),lambda q:q["trusted_identity"].update(sessionActive=False),lambda q:q["trusted_identity"].update(epoch=3),lambda q:q["trusted_receipt"].update(state="committed"),lambda q:q["trusted_receipt"].update(state="abandoned"),lambda q:q["trusted_control"].update(revision=4),lambda q:q["trusted_control"].update(state="paused"),lambda q:q["remote"].update(subject="fixture-other"),lambda q:q["local"]["rows"][0].__setitem__(1,'{"logs":{"changed":true}}'),lambda q:q["candidate"].pop(),lambda q:q["candidate"].append(["bfit-display-preferences-v1","{}"]),lambda q:q["trusted_review"].update(safetyClear=False),lambda q:q["trusted_review"].update(nativeValid=False),lambda q:q["trusted_review"].update(observedHistoryPreserved=False),lambda q:q["binding"].update(recordCount=True),lambda q:q["binding"].update(tenant="fixture-other"),lambda q:q["binding"].update(epoch=2**53)]
        for i,edit in enumerate(edits):
            with self.subTest(i=i):
                q=self.setup_case();edit(q);v=preflight(**q);self.assertEqual(v["status"],"review-required");self.assertFalse(v["uploadAuthorized"])
    def test_js_python_exact_bytes(self):
        q=self.setup_case()
        script='import {nineSnapshotDigest} from "./technical/app-integration/nine-family-bound-consent.fixture.mjs";import {createHash} from "node:crypto";let s="";for await(const c of process.stdin)s+=c;const x=JSON.parse(s);const result={};for(const k of ["base","local","remote"])result[k]=await nineSnapshotDigest(x[k]);result.candidate=createHash("sha256").update(JSON.stringify({subject:x.base.subject,rows:x.candidate.slice().sort(([a],[b])=>a<b?-1:a>b?1:0)})).digest("hex");console.log(JSON.stringify(result));'
        result=json.loads(subprocess.check_output(["node","--input-type=module","-e",script],input=json.dumps({k:q[k] for k in ("base","local","remote","candidate")}).encode(),timeout=10))
        for k in ("base","local","remote","candidate"):self.assertEqual(result[k],q["binding"][k+"Digest"])
    def test_real_utf8_limit_and_unknown(self):
        for key,raw in [("bfit-50plus-v1",json.dumps({"note":"😀"*2_000_001},ensure_ascii=False)),("bfit-safety-v1:hold:fixture","{}"),("bfit-display-preferences-v1","{}")]:
            with self.assertRaises(ValueError):candidate_digest(S,[[key,raw]])
    def test_order_and_revision(self):
        a=copy.deepcopy(BASE);b=copy.deepcopy(BASE);b["rows"].reverse()
        self.assertEqual(snapshot_digest(a,S),snapshot_digest(b,S));b["revision"]+=1;self.assertNotEqual(snapshot_digest(a,S),snapshot_digest(b,S))
if __name__=="__main__":unittest.main()
