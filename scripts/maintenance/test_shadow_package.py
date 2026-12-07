import tempfile, unittest
from pathlib import Path
from archive_review import digest,inspect_archive
from shadow_package import plan,write_shadow
class ShadowTests(unittest.TestCase):
    def fixtures(self):
        data={'index.html':b'<h1>keep</h1>','technical/tests/test_alpha.py':b'fixture alpha','technical/tests/test_beta.py':b'fixture beta','docs/help.md':b'Run test_beta.py','scripts/important.mjs':b'keep'}
        actual={p:{'sha':digest(b),'bytes':len(b)} for p,b in data.items()}
        inv={'commit':'x','files':[{'path':p,**m} for p,m in actual.items()],'static_edges':[]}
        review={'commit':'x','preserve_candidates':['index.html'],'promoted_by_static_closure':[]}
        return data,actual,inv,review
    def test_conservative_plan(self):
        d,a,i,r=self.fixtures();p=plan(a,i,r,d.__getitem__)
        self.assertEqual(p['omitted_paths'],['technical/tests/test_alpha.py'])
        self.assertIn('docs/help.md',p['blocked_candidates']['technical/tests/test_beta.py'])
        self.assertIn('scripts/important.mjs',p['retained_paths']);self.assertFalse(p['authorizes_deployment'])
    def test_static_reference(self):
        d,a,i,r=self.fixtures();i['static_edges']=[{'source':'index.html','target':'technical/tests/test_alpha.py'}]
        self.assertEqual(plan(a,i,r,d.__getitem__)['omitted_paths'],[])
    def test_preserved(self):
        d,a,i,r=self.fixtures();r['promoted_by_static_closure']=['technical/tests/test_alpha.py']
        self.assertEqual(plan(a,i,r,d.__getitem__)['omitted_paths'],[])
    def test_revision_and_parity(self):
        d,a,i,r=self.fixtures();r['commit']='y'
        with self.assertRaises(ValueError):plan(a,i,r,d.__getitem__)
        r['commit']='x';i['files'][0]['sha']='incorrect'
        with self.assertRaises(ValueError):plan(a,i,r,d.__getitem__)
    def test_roundtrip(self):
        d,a,i,r=self.fixtures();p=plan(a,i,r,d.__getitem__)
        with tempfile.TemporaryDirectory() as t:
            out=Path(t)/'shadow.tar.gz';write_shadow(out,a,p['retained_paths'],d.__getitem__)
            self.assertEqual(inspect_archive(out),{k:a[k] for k in p['retained_paths']})
            with self.assertRaises(FileExistsError):write_shadow(out,a,p['retained_paths'],d.__getitem__)
if __name__=='__main__':unittest.main()
