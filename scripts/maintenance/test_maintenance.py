import json, subprocess, tempfile, unittest
from pathlib import Path
from repository_inventory import snapshot, compare, resolve, batch_blobs
from maintenance_review import deployment_review, selection, WORKFLOWS, ADDITIONAL

class InventoryTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(); self.p=Path(self.tmp.name)
        self.g('init','-q'); self.g('config','user.name','Synthetic Test'); self.g('config','user.email','test@example.invalid')
        self.put('index.html','<a href="guides/demo/#chapter">Guide</a><script src="shared/a.js"></script><a href="https://example.invalid/private">External</a>')
        self.put('guides/demo/index.html','<h2 id="chapter">Chapter</h2><script src="../../shared/a.js"></script>')
        self.put('shared/a.js','import "./b.js"; const s=localStorage;')
        self.put('shared/b.js','export const x = 1;'); self.put('shared/c.js','export const x = 1;')
        self.put('assets/a.css','body{background:url(../shared/b.js)}'); self.g('add','.'); self.g('commit','-qm','fixture'); self.old=snapshot(self.p,'HEAD')
    def tearDown(self): self.tmp.cleanup()
    def g(self,*args): return subprocess.check_output(['git','-C',str(self.p),*args])
    def put(self,p,s): f=self.p/p; f.parent.mkdir(parents=True,exist_ok=True); f.write_text(s)
    def test_inventory(self): self.assertEqual(self.old['tracked_files'],6); self.assertTrue(all(f['lifecycle']=='unverified' for f in self.old['files']))
    def test_edges(self):
        es=self.old['static_edges']; self.assertTrue(any(e['target']=='guides/demo/index.html' and e['fragment']=='chapter' for e in es)); self.assertTrue(any(e['source']=='shared/a.js' and e['target']=='shared/b.js' for e in es)); self.assertTrue(any(e['source']=='assets/a.css' and e['target']=='shared/b.js' for e in es)); self.assertNotIn('example.invalid',json.dumps(es))
    def test_duplicate_and_storage(self): self.assertIn(['shared/b.js','shared/c.js'],self.old['exact_blob_duplicates']); self.assertIn('shared/a.js',self.old['storage_review_paths'])
    def test_pinned_commit_and_diff(self):
        (self.p/'shared/b.js').unlink(); self.g('add','-A'); self.g('commit','-qm','remove'); new=snapshot(self.p,'HEAD'); d=compare(self.old,new); self.assertEqual(d['removed'],['shared/b.js']); self.assertEqual(d['removed_with_previous_static_consumers']['shared/b.js'],['assets/a.css','shared/a.js']); self.assertEqual(snapshot(self.p,self.old['commit'])['tracked_files'],6); self.assertTrue(any(e['status']=='missing-static-target' for e in new['static_edges']))
    def test_worktree_ignored(self): self.put('untracked-private.txt','not a committed file'); self.assertEqual(snapshot(self.p,'HEAD')['tracked_files'],6)
    def test_resolution(self): self.assertEqual(resolve('index.html','/bfit/guides/demo/#chapter',{'guides/demo/index.html'}),('guides/demo/index.html','present','chapter')); self.assertEqual(resolve('index.html','../oops',set())[1],'outside-repository')
    def test_root_without_slash(self): self.assertEqual(resolve('guides/demo/index.html','https://vtrackstar.github.io/bfit',{'index.html'}),('index.html','present',None))
    def test_malformed_base_context(self):
        self.put('bad.html','<base href="/bfit/"><a href="https://[bad">Bad link</a>'); self.g('add','.'); self.g('commit','-qm','bad fixture'); s=snapshot(self.p,'HEAD'); self.assertTrue(any(e['status']=='unresolved-syntax' for e in s['static_edges']))

    def test_css_context_not_javascript(self):
        self.put('context.html','<style>body{background:url(shared/b.js)}</style><div style="background:url(shared/c.js)">url(fake-text)</div><script>URL.createObjectURL(blob); URL.revokeObjectURL(url);</script><script type="application/json">{"example":"url(fake-data)"}</script>')
        self.g('add','.'); self.g('commit','-qm','context fixture'); s=snapshot(self.p,'HEAD')
        edges=[e for e in s['static_edges'] if e['source']=='context.html' and e['kind']=='css-literal']
        self.assertEqual({e['target'] for e in edges},{'shared/b.js','shared/c.js'})
        self.assertTrue(all(e['status']=='present' for e in edges))
    def test_real_missing_css_and_module(self):
        self.put('missing.html','<style>body{background:url(missing.png)}</style><script type="module">import "./missing.mjs";</script>')
        self.g('add','.'); self.g('commit','-qm','missing fixture'); s=snapshot(self.p,'HEAD')
        self.assertEqual({e['target'] for e in s['static_edges'] if e['source']=='missing.html' and e['status']=='missing-static-target'},{'missing.png','missing.mjs'})

    def test_batch_blob_boundaries_and_binary_skip(self):
        self.put('empty.js',''); self.put('multiline.js','export const a = 1;\n\n')
        (self.p/'invalid.js').write_bytes(b'\xff\n')
        self.g('add','.'); self.g('commit','-qm','batch bytes')
        report=snapshot(self.p,'HEAD')
        self.assertIn('invalid.js',report['skipped_paths'])
        self.assertNotIn('empty.js',report['skipped_paths'])
        rows=[(f['path'],f) for f in report['files']]
        for count in (1,2,64):
            values=list(batch_blobs(self.p,rows,max_count=count,max_bytes=16))
            self.assertEqual([p for p,_,_ in values],[p for p,_ in rows])
            for p,f,b in values:
                self.assertEqual(b,self.g('cat-file','blob',f['sha']))
    def test_batch_fallback_preserves_read(self):
        from unittest.mock import patch
        f=self.old['files'][0]; actual=subprocess.check_output
        def invalid_batch(args,*a,**kw):
            if args[-2:]==['cat-file','--batch']: return b'malformed'
            return actual(args,*a,**kw)
        with patch('repository_inventory.subprocess.check_output',side_effect=invalid_batch):
            self.assertEqual(list(batch_blobs(self.p,[(f['path'],f)]))[0][2],self.g('cat-file','blob',f['sha']))

def snap(files,edges=(),commit='x'):
    return {'commit':commit,'tracked_bytes':len(files),'files':[{'path':p,'sha':sha,'mode':'100644','bytes':1} for p,sha in files.items()], 'static_edges':[{'source':s,'target':t} for s,t in edges]}

class ReviewTests(unittest.TestCase):
    def test_transitive_closure(self):
        s=snap({'index.html':'a','config/x.json':'b','docs/x.json':'c','scripts/x.js':'d'}, [('index.html','config/x.json'),('config/x.json','docs/x.json')]); r=deployment_review(s)
        self.assertEqual(r['promoted_by_static_closure'],['config/x.json','docs/x.json']); self.assertEqual(r['remaining_review_paths'],['scripts/x.js']); self.assertFalse(r['exclusion_approved'])
    def test_missing_dependency(self):
        self.assertEqual(deployment_review(snap({'index.html':'a'},[('index.html','shared/missing.js')]))['unresolved_static_targets'],['shared/missing.js'])
    def test_legacy_roots_and_unknown(self):
        r=deployment_review(snap({p:'a' for p in ['.nojekyll','404.html','google123.html','guides/legacy/index.html','new-folder/x.html']})); self.assertEqual(len(r['preserve_candidates']),4); self.assertIn('new-folder/x.html',r['remaining_review_paths'])
    def test_shared_change(self):
        old=snap({'shared/safety-ledger.js':'1'}); new=snap({'shared/safety-ledger.js':'2'},commit='y'); r=selection(old,new,{'app':['shared/safety-ledger.js']}); self.assertEqual(set(r['suggested_workflows']),WORKFLOWS); self.assertEqual(set(r['additional_review_suites']),ADDITIONAL); self.assertIn('app',r['active_workstream_overlap']); self.assertFalse(r['authorizes_release'])
    def test_deleted_dependency_old_edges(self):
        old=snap({'guides/conditioning/style.css':'1','guides/mobility/index.html':'2'},[('guides/mobility/index.html','guides/conditioning/style.css')]); new=snap({'guides/mobility/index.html':'2'},commit='y'); r=selection(old,new); self.assertIn('guides/mobility/index.html',r['static_impacted_paths']); self.assertIn('mobility-development',r['suggested_workflows']); self.assertIn('removal-review-required',r['manual_review_flags'])
    def test_unknown_change_fails_conservative(self):
        r=selection(snap({}),snap({'new/unknown.bin':'1'},commit='y')); self.assertEqual(set(r['suggested_workflows']),WORKFLOWS); self.assertIn('unclassified-change-full-review',r['manual_review_flags'])
    def test_new_workflow_is_never_silently_ignored(self):
        old=snap({'index.html':'a','.github/workflows/future-check.yml':'1'})
        new=snap({'index.html':'b','.github/workflows/future-check.yml':'1'},commit='y')
        result=selection(old,new)
        self.assertIn('future-check',result['suggested_workflows'])
        self.assertIn('new-or-unmapped-workflow-review',result['manual_review_flags'])
    def test_current_5k_and_guide_suites(self):
        result=selection(snap({'milestones/first-5k/index.html':'1'}),snap({'milestones/first-5k/index.html':'2'},commit='y'))
        self.assertTrue({'web-5k-safeguards','guide-navigation','visual-teaching-probes','education-release-boundary'}<=set(result['suggested_workflows']))
    def test_no_change(self):
        s=snap({'index.html':'a'}); r=selection(s,s); self.assertEqual(r['suggested_workflows'],[]); self.assertEqual(r['manual_review_flags'],[])
    def test_commercial_change(self):
        r=selection(snap({'config/bfit-program-catalog.json':'1'}),snap({'config/bfit-program-catalog.json':'2'},commit='y')); self.assertIn('paid-program-dry-run',r['suggested_workflows']); self.assertIn('technical-backend',r['suggested_workflows']); self.assertIn('commercial-catalog-and-journey-review',r['manual_review_flags'])
if __name__=='__main__': unittest.main()
