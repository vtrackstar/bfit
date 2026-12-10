import unittest
from .hosted_increment_admission_contract import matches,FIELDS,SCOPES
class HostedIncrementAdmissionContract(unittest.TestCase):
    def test_binding(self):
        e=dict(subject="fixture-subject",session="fixture-session",account="fixture-account",intent="fixture-intent",expectedRevision=2,baseDigest="a"*64,candidateDigest="b"*64,scope="restored-weekend-completed-append-v1",identityRevision=3,consentRevision=2,epoch=3,validatorSeal="c"*64,issuedAt=1000,expiresAt=2000)
        for scope in SCOPES:
            q=dict(e,scope=scope)
            self.assertTrue(matches(q,q.copy(),1001))
        for k in FIELDS:
            q=e.copy();q[k]=None
            self.assertFalse(matches(q,e,1001),k)
            self.assertFalse(matches(q,q.copy(),1001),k)
        self.assertFalse(matches(e,e,999))
        self.assertFalse(matches(e,e,2000))
        self.assertFalse(matches(dict(e,verified=True),e,1001))
        q=dict(e,expectedRevision=True)
        self.assertFalse(matches(q,q.copy(),1001))
        q=dict(e,expiresAt=121001)
        self.assertFalse(matches(q,q.copy(),1001))
