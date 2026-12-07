import unittest
from branch_review import classify
class BranchTests(unittest.TestCase):
    def test_zero_ahead(self): self.assertEqual(classify(0),'reachable-history-candidate')
    def test_unique(self): self.assertEqual(classify(2),'unique-ancestry-review')
    def test_protected(self): self.assertEqual(classify(0,True),'protected-workstream')
    def test_trigger(self): self.assertEqual(classify(0,False,True),'workflow-reference-review')
if __name__=='__main__':unittest.main()
