import io, tarfile, tempfile, unittest, zipfile
from pathlib import Path
from archive_review import inspect_archive, compare_archive, digest

class ArchiveTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(); self.p=Path(self.tmp.name)
    def tearDown(self):self.tmp.cleanup()
    def tar(self,name='index.html',kind=tarfile.REGTYPE):
        b=io.BytesIO()
        with tarfile.open(fileobj=b,mode='w') as t:
            m=tarfile.TarInfo(name);m.type=kind
            if kind==tarfile.REGTYPE: m.size=3;t.addfile(m,io.BytesIO(b'abc'))
            else: m.linkname='/outside';t.addfile(m)
        return b.getvalue()
    def test_nested_pages_archive(self):
        p=self.p/'pages.zip'
        with zipfile.ZipFile(p,'w') as z:z.writestr('artifact.tar',self.tar('./index.html'))
        self.assertEqual(inspect_archive(p),{'index.html':{'bytes':3,'sha':digest(b'abc')}})
    def test_direct_zip(self):
        p=self.p/'pages.zip'
        with zipfile.ZipFile(p,'w') as z:z.writestr('index.html','abc')
        self.assertEqual(inspect_archive(p)['index.html']['sha'],digest(b'abc'))
    def test_traversal(self):
        p=self.p/'bad.tar';p.write_bytes(self.tar('../escape'))
        with self.assertRaises(ValueError):inspect_archive(p)
    def test_symlink(self):
        p=self.p/'bad.tar';p.write_bytes(self.tar('link',tarfile.SYMTYPE))
        with self.assertRaises(ValueError):inspect_archive(p)
    def test_duplicate(self):
        p=self.p/'bad.zip'
        with zipfile.ZipFile(p,'w') as z:z.writestr('index.html','abc');z.writestr('./index.html','abc')
        with self.assertRaises(ValueError):inspect_archive(p)
    def test_compare(self):
        a={'index.html':{'bytes':3,'sha':'a'},'extra':{'bytes':1,'sha':'b'}}
        e={'index.html':{'sha':'c'},'legacy.html':{'sha':'d'}}
        r=compare_archive(a,e,['index.html','legacy.html'])
        self.assertEqual(r['different_bytes'],['index.html']);self.assertEqual(r['missing_required_paths'],['legacy.html'])
        self.assertEqual(r['not_in_source'],['extra']);self.assertFalse(r['authorizes_deployment'])
    def test_archive_groups(self):
        a={'index.html':{'bytes':3,'sha':'a'},'scripts/x.py':{'bytes':4,'sha':'b'}}
        r=compare_archive(a,a,['index.html'])
        self.assertEqual(r['deployment_groups']['preserve-candidate'],{'files':1,'bytes':3})
        self.assertEqual(r['deployment_groups']['development-review'],{'files':1,'bytes':4})
        self.assertEqual(sum(x['bytes'] for x in r['deployment_groups'].values()),7)
if __name__=='__main__':unittest.main()
