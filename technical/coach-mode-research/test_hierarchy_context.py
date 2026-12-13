import unittest
from hierarchy_context import hierarchy_context


def cell(a,v,kind='literal'):
    return {'address':a,'value':v,'kind':kind}


def run(cells=None, merges=None, visibility=None, state='visible'):
    return hierarchy_context({'cells':cells if cells is not None else [cell('A2','Base'),cell('B2','Week 1')],'merges':merges if merges is not None else ['A2:A3'],'visibility':visibility if visibility is not None else {'complete':True,'rows':[],'columns':[]},'state':state},{'phase':1,'microcycle':2},2,4)


class Test(unittest.TestCase):
    def test_explicit_merge(self): self.assertEqual(run()['rows'][1]['phase']['anchor'],'A2')
    def test_no_fill_forward(self): self.assertIsNone(run()['rows'][2]['phase']['anchor'])
    def test_missing_microcycle(self): self.assertIsNone(run()['rows'][1]['microcycle']['anchor'])
    def test_literal_same_label_separate(self): self.assertEqual(run([cell('A2','Base'),cell('A4','Base')])['rows'][2]['phase']['anchor'],'A4')
    def test_hidden_anchor(self): self.assertIn('hidden-context',run(visibility={'complete':True,'rows':[[2,2]],'columns':[]})['rows'][1]['phase']['flags'])
    def test_formula_held(self): self.assertIsNone(run([cell('A2','Base','formula')])['rows'][0]['phase']['anchor'])
    def test_cross_column_merge(self): self.assertIn('merge-scope-review',run(merges=['A2:B3'])['rows'][1]['phase']['flags'])
    def test_outside_selected_merge(self): self.assertIn('merge-scope-review',run(merges=['A2:A5'])['rows'][0]['phase']['flags'])
    def test_subordinate_held(self): self.assertIn('subordinate-value-review',run([cell('A2','Base'),cell('A3','Other')])['rows'][1]['phase']['flags'])
    def test_overlap(self):
        with self.assertRaises(ValueError): run(merges=['A2:A3','A3:A4'])
    def test_unknown_visibility(self):
        with self.assertRaises(ValueError): run(visibility={'complete':False,'rows':[],'columns':[]})
    def test_no_authority(self): self.assertFalse(run()['assignmentAuthorized']);self.assertFalse(run()['rows'][0]['phase']['reviewed'])


if __name__=='__main__': unittest.main()
