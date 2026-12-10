"""Small local structural smoke; actual native evidence remains browser-only."""
import copy,os,secrets,unittest
from .rotated_native_trusted_sync_fixture import rehearse
from .test_private_session_fence_fixture import A,S,X
from .test_hosted_increment_admission_ticket import envelope
from .hosted_increment_admission_ticket import issue
from .nine_family_server_preflight import KEYS,raw_digest
from .increment_nine_durable import ALL_SCOPES

@unittest.skipUnless(os.environ.get("CI")=="true" and os.environ.get("BFIT_SYNTHETIC_DSN"),"isolated CI only")
class RotatedNativeSmoke(unittest.TestCase):
    def test_structural_weekend_transport(self):
        k="bfit-weekend-warrior-v1"
        old=[[x,'{"logs":{"1-0":{"done":false,"note":"","mode":"Cardio"}}}' if x==k else '{}'] for x in sorted(KEYS)]
        new=copy.deepcopy(old)
        next(v for v in new if v[0]==k)[1]='{"logs":{"1-0":{"done":true,"note":"","mode":"Cardio"}}}'
        e=dict(envelope(),subject=A,session=S,account=X,intent="fixture-native-increment-1",expectedRevision=1,baseDigest=raw_digest(old),candidateDigest=raw_digest(new),scope=ALL_SCOPES[k])
        key=secrets.token_bytes(32);t=issue(key,e,1001,review=lambda _:True)
        self.assertEqual(rehearse(key,t,e,[old],new,1001),dict(rotatedNativeDenials=13,rotatedNativeAppend=True,rotatedNativeReceipt=True,rotatedNativeDatabaseClock=True,rotatedNativeRollback=True))
        print("ROTATED_NATIVE_STRUCTURAL_SMOKE_PASS; denials=13; actual_native_origin=false; hosted_write_enabled=false")
