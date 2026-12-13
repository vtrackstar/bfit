import unittest
from layout_inventory import horizontal_candidates

def c(a,v,kind='literal',typ='s'): return {'address':a,'value':v,'kind':kind,'type':typ}
def sheet(rows,state='visible'):
    headers=[c(f'{col}1',day) for col,day in zip('BCDEFGH',['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'])]
    return {'layout':'horizontal-week','state':state,'cells':headers+rows,'merges':[]}
class Test(unittest.TestCase):
    def test_two_sessions_and_blank(self):
        r=horizontal_candidates(sheet([c('A2','AM'),c('B2','Run'),c('A3','PM'),c('B3','Lift'),c('D3','')]))
        self.assertEqual([(x['address'],x['weekday'],x['raw']) for x in r['candidates']],[('B2','monday','Run'),('B3','monday','Lift')]);self.assertEqual(r['candidates'][1]['context'][0]['value'],'PM'); self.assertEqual(r['authority'],'none')
    def test_calculated_is_not_observation(self):
        r=horizontal_candidates(sheet([c('B2','0','formula','n'),c('C2','0','literal','n')]))
        self.assertEqual(r['candidates'],[]); self.assertEqual(len(r['issues']),2); self.assertEqual(r['disposition'],'HOLD')
    def test_hidden_requires_review(self): self.assertEqual(horizontal_candidates(sheet([c('B2','Run')],'hidden'))['disposition'],'HOLD')
    def test_duplicate_header(self):
        s=sheet([]);s['cells'] += [c(f'{col}2',day) for col,day in zip('BCDEFGH',['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'])];self.assertEqual(horizontal_candidates(s)['reason'],'weekday header ambiguous')
    def test_unknown_layout(self): self.assertEqual(horizontal_candidates({'layout':'unclassified-review'})['disposition'],'HOLD')
if __name__=='__main__': unittest.main()
