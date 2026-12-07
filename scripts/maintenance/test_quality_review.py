import json, unittest
from quality_review import AUTHORITY,documentation,sizes,size_changes,hygiene
class QualityTests(unittest.TestCase):
    def fixture(self):
        data={p:'' for p in AUTHORITY.values()}
        def put(k,v): data[AUTHORITY[k]]=json.dumps(v)
        put('journey-contracts',{'status':'All 1 journeys','resources':[{'path':'index.html','journeys':[{},{}]}]})
        put('exercise-snapshot',{'entries':[{},{}]})
        data[AUTHORITY['exercise-editorial-map']]='both contain **1 written-reviewed movement records**'
        put('design-manifest',{'index.html':[]})
        put('program-catalog',{'groups':[{'items':[{},{}]}]})
        put('video-catalog',{'families':[{'prices':[{}]}]})
        put('coaching-catalog',{'tiers':[{}]})
        data[AUTHORITY['owner-orientation']]='The current catalog has **4 offerings**'
        data['index.html']='test'
        return data
    def test_counts_and_drift(self):
        d=self.fixture();r=documentation(d.__getitem__,set(d))
        self.assertEqual(r['counts']['catalog_total'],4)
        self.assertEqual(r['counts']['journeys'],2)
        self.assertEqual([x['field'] for x in r['findings'] if x['code']=='count-drift'],['status.journeys','published entries'])
    def test_current_metadata_without_duplicate_count(self):
        d=self.fixture()
        j=json.loads(d[AUTHORITY['journey-contracts']]);j['status']='Consult per-journey contracts and verification evidence; this inventory is not release approval.'
        d[AUTHORITY['journey-contracts']]=json.dumps(j)
        d[AUTHORITY['exercise-editorial-map']]='both contain **2 movement records**'
        result=documentation(d.__getitem__,set(d))
        self.assertEqual(result['counts']['journeys'],2)
        self.assertEqual(result['findings'],[])
    def test_missing_authority_and_resource(self):
        d=self.fixture();del d['index.html'];del d[AUTHORITY['design']]
        r=documentation(d.__getitem__,set(d));self.assertTrue({'authority-path-missing','resource-path-missing','design-page-missing'}<={x['code'] for x in r['findings']})
    def test_invalid_json(self):
        d=self.fixture();d[AUTHORITY['exercise-snapshot']]='not JSON'
        self.assertIn('source-unavailable-or-invalid',[x['code'] for x in documentation(d.__getitem__,set(d))['findings']])
    def test_sizes_repeatable(self):
        f=[{'path':'index.html','mode':'100644'}]; a=sizes(f,lambda p:b'a'*100);b=sizes(f,lambda p:b'a'*200)
        self.assertEqual(a,sizes(f,lambda p:b'a'*100));self.assertEqual(size_changes(a,b)[0]['source_delta'],100)
    def test_hygiene(self):
        f=[{'path':'.github/workflows/x.yml','mode':'100644'},{'path':'.env','mode':'100644'},{'path':'.env.example','mode':'100644'}]
        r=hygiene(f,lambda p:b'- uses: actions/checkout@v4\n- run: npm install --no-save playwright\n')
        self.assertEqual({x['code'] for x in r['findings']},{'sensitive-filename-review','action-ref-not-immutable-review','unpinned-browser-dependency-review','workflow-top-level-permissions-review'})
        self.assertNotIn('.env.example',[x['path'] for x in r['findings']])
    def test_pinned_deps(self):
        f=[{'path':'.github/workflows/x.yml','mode':'100644'}]
        r=hygiene(f,lambda p:('permissions:\n  contents: read\n- uses: actions/checkout@'+'a'*40+'\n- run: npm install playwright@1.58.2\n').encode())
        self.assertEqual(r['findings'],[])
if __name__=='__main__': unittest.main()
