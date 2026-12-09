import unittest
from copy import deepcopy
from .hosted_sync_admission_candidate import evaluate

class AdmissionTest(unittest.TestCase):
    def setUp(self):
        self.now=1700000000
        self.subject="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
        self.sid="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
        self.other="cccccccc-cccc-4ccc-8ccc-cccccccccccc"
        self.args=[
            dict(verified=True,iss="https://plymigufepnnlzgybpuh.supabase.co/auth/v1",aud="authenticated",sub=self.subject,session_id=self.sid,iat=self.now-10,exp=self.now+300,alg="ES256"),
            dict(subject=self.subject,sessionId=self.sid,active=True,checkedAt=self.now,expires=self.now+300),
            dict(subject=self.subject,epoch=3,enabled=True,role="client",lifecycle="active"),
            dict(subject=self.subject,sessionId=self.sid,epoch=3,consent=True,operation="sync",expectedRevision=9,expires=self.now+60,requestId=self.other,payloadDigest="a"*64),
            dict(subject=self.subject,epoch=3,revision=9,safetyHold=False),
            self.now
        ]
    def check(self,*changes):
        args=deepcopy(self.args)
        for i,k,v in changes:args[i][k]=v
        result=evaluate(*args,fictional=True)
        self.assertIs(result["writeAuthorized"],False)
        self.assertIs(result["releaseAdmission"],False)
        return result
    def test_match_review_only(self):
        r=self.check()
        self.assertEqual(r["status"],"fictional-admission-reviewed")
        self.assertTrue(r["requiresAtomicRecheck"])
        self.assertTrue(r["requiresReceiptReconciliation"])
    def test_environment_denied(self):
        self.assertEqual(evaluate(*self.args)["status"],"review-required")
    def test_adversarial(self):
        cases=[
          (0,"verified",False),(0,"iss","https://wrong.example/auth/v1"),
          (0,"aud","anon"),(0,"alg","none"),(0,"sub",self.other),
          (0,"iat",self.now-301),(0,"iat",self.now+1),(0,"exp",self.now),
          (0,"exp",self.now+4000),(1,"active",False),(1,"checkedAt",self.now-1),
          (1,"expires",self.now),(1,"subject",self.other),(1,"sessionId",self.other),
          (2,"enabled",False),(2,"lifecycle","paused"),(2,"lifecycle","deleted"),
          (2,"role","admin"),(2,"epoch",4),(2,"subject",self.other),
          (3,"consent",False),(3,"epoch",2),(3,"sessionId",self.other),
          (3,"subject",self.other),(3,"expires",self.now),(3,"expires",self.now+121),
          (3,"operation","restore"),(3,"requestId","invalid"),(3,"payloadDigest","bad"),
          (3,"expectedRevision",8),(3,"expectedRevision",10),
          (4,"safetyHold",True),(4,"subject",self.other),(4,"epoch",4),
          (4,"revision",True),(4,"revision",-1)
        ]
        for case in cases:
            with self.subTest(case=case):self.assertEqual(self.check(case)["status"],"review-required")
    def test_malformed_inputs(self):
        for index in range(5):
            for bad in (None,[],{},{"unexpected":True}):
                args=deepcopy(self.args);args[index]=bad
                with self.subTest(index=index,bad=bad):
                    self.assertEqual(evaluate(*args,fictional=True)["status"],"review-required")
    def test_cross_owner_even_with_valid_proof(self):
        self.assertEqual(self.check((0,"sub",self.other),(1,"subject",self.other))["status"],"review-required")
if __name__=="__main__":unittest.main()
