"""Synthetic binding tests only: mock process evidence, not actual native replay."""
import copy,json,os,secrets,subprocess,unittest
from unittest.mock import patch
from .contracts import Hold
from .hosted_native_admission_bridge_fixture import issue_reviewed_fixture
from .hosted_increment_admission_ticket import verify
from .increment_nine_durable import ALL_SCOPES
from .nine_family_server_preflight import KEYS,raw_digest,snapshot_digest,candidate_digest

class BridgeTests(unittest.TestCase):
    def setUp(self):
        self.key=secrets.token_bytes(32)
        subject="fixture-owner";k="bfit-weekend-warrior-v1";scope=ALL_SCOPES[k]
        old=[[x,'{"logs":{}}' if x==k else '{}'] for x in sorted(KEYS)]
        new=copy.deepcopy(old)
        next(v for v in new if v[0]==k)[1]='{"logs":{"1-0":{"done":true}}}'
        self.base=dict(subject=subject,revision=1,quarantined=False,rows=old)
        s=dict(schema=1,revision=2,quarantined=False,rows=new)
        b=dict(subject=subject,scope=scope,baseRevision=1,remoteRevision=1,sourceRevision=2,sourceDigest=raw_digest(s),baseDigest=snapshot_digest(self.base,subject),localDigest=snapshot_digest(dict(subject=subject,revision=2,quarantined=False,rows=new),subject),candidateDigest=candidate_digest(subject,new),activationDigest="a"*64,recordCount=9)
        self.packet=dict(binding=b,snapshot=s,rows=new)
        self.context=dict(subject=subject,session="fixture-session",account="fixture-account",intent="fixture-intent",expectedRevision=1,identityRevision=1,consentRevision=1,epoch=2,enabled=True,active=True)
        self.proof=dict(status="server-increment-reviewed",baseDigest=b["baseDigest"],candidateDigest=b["candidateDigest"],sourceDigest=b["sourceDigest"],scope=scope,key=k,releaseAdmission=False)
    def call(self,**kw):
        return issue_reviewed_fixture(self.key,**{**dict(context=self.context,base=self.base,packet=self.packet,fixture_now=1000,clock=lambda:2000),**kw})
    @patch.dict(os.environ,{"CI":"true","BFIT_SERVER_NATIVE_REVIEW":"1"})
    def test_binding_and_denials(self):
        with patch("technical.backend.hosted_native_admission_bridge_fixture.subprocess.run") as process:
            process.return_value=subprocess.CompletedProcess([],0,stdout=json.dumps(self.proof).encode())
            t=self.call();e=t["envelope"]
            self.assertTrue(verify(self.key,t,e,2000))
            self.assertEqual(e["baseDigest"],raw_digest(self.base["rows"]))
            self.assertEqual(e["candidateDigest"],raw_digest(self.packet["rows"]))
            self.assertNotEqual(e["candidateDigest"],self.proof["candidateDigest"])
            self.assertEqual(e["issuedAt"],2000)
            for patch_value in (dict(active=False),dict(enabled=False),dict(expectedRevision=2),dict(subject="fixture-rival")):
                with self.assertRaises(Hold):self.call(context=dict(self.context,**patch_value))
            with self.assertRaises(Hold):self.call(packet=dict(self.packet,independentReview=self.proof))
            changed=copy.deepcopy(self.packet);changed["rows"][0][1]='{"changed":true}'
            with self.assertRaises(Hold):self.call(packet=changed)
            for bad in (dict(self.proof,releaseAdmission=True),dict(self.proof,candidateDigest="0"*64),dict(self.proof,scope="other"),dict(self.proof,key="other"),{}):
                process.return_value=subprocess.CompletedProcess([],0,stdout=json.dumps(bad).encode())
                with self.assertRaises(Hold):self.call()
            process.side_effect=subprocess.TimeoutExpired("node",45)
            with self.assertRaises(Hold):self.call()
