"""Rollback-only cross-runtime codec parity, not native semantic qualification."""
import copy,json,os,subprocess,unittest
from pathlib import Path
from psycopg.types.json import Jsonb
from .store import connect
from .nine_family_server_preflight import KEYS,raw_digest
from .history_shadow_rehearsal import fingerprint
from .increment_nine_durable import ALL_SCOPES

ROOT=Path(__file__).resolve().parents[1]/"provider-sandbox"
def compact(value):
    return json.dumps(value,ensure_ascii=False,separators=(",",":"))
def definition(path,name):
    # Read exact applied source, never execute the migration or role grants.
    text=(ROOT/path).read_text()
    # The function body includes semicolons, so anchor the closing delimiter.
    start=text.index("CREATE FUNCTION bfit_account."+name+"(")
    end=text.index("\n$$;",start)+4
    return text[start:end]

@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN") and os.environ.get("CI")=="true","isolated CI database required")
class AllScopeTransportTests(unittest.TestCase):
    def test_raw_sql_js_parity(self):
        first="bfit_admitted_qa_history_first_link-applied-20261210065910.sql"
        prior="bfit_admitted_qa_history_increment-applied-20261210071819.sql"
        keys=sorted(KEYS);weekend="bfit-weekend-warrior-v1"
        seed=[[k,compact({"note":"start 🏃 café","history":[]})] for k in keys]
        visit={"done":False,"note":"","mode":"Cardio"}
        seed[keys.index(weekend)][1]=compact({"logs":{"1-0":visit},"note":"🏃"})
        rows=copy.deepcopy(seed);cases=[];expected=[]
        for i,k in enumerate(keys):
            new=copy.deepcopy(rows)
            new[i][1]=compact({"logs":{"1-0":dict(visit,done=True)},"note":"🏃"} if k==weekend else {"note":"start 🏃 café","history":["🏋️ done"]})
            cases.append(dict(old=compact(rows),next=compact(new),revision=i+2))
            expected.append(ALL_SCOPES[k]);rows=new
        result=subprocess.run(["node",str(ROOT/"all-scope-delta-parity.fixture.mjs")],input=compact(cases),text=True,capture_output=True,timeout=30,check=True)
        js=json.loads(result.stdout);self.assertEqual(len(js),9)
        with connect() as db,db.transaction(force_rollback=True):
            db.execute("SET LOCAL statement_timeout = '10s'")
            db.execute("CREATE SCHEMA bfit_account")
            for name,source in (("qa_canonical_nine",first),("qa_delta_fingerprint",prior),("qa_weekend_delta",prior)):
                db.execute(definition(source,name))
            db.execute((ROOT/"candidates/all_scope_delta_transport_candidate.sql").read_text())
            for q,scope,j in zip(cases,expected,js):
                a,b,r=q["old"],q["next"],q["revision"]
                e=db.execute("SELECT bfit_account.candidate_scope_delta(%s,%s,%s) e",(a,b,r)).fetchone()["e"]
                self.assertEqual(e,j["event"]);self.assertEqual(e["scope"],scope)
                self.assertEqual(e["baseDigest"],raw_digest(json.loads(a)))
                self.assertEqual(e["nextDigest"],raw_digest(json.loads(b)))
                self.assertEqual(db.execute("SELECT bfit_account.qa_delta_fingerprint(%s) h",(Jsonb(e),)).fetchone()["h"],j["fingerprint"])
                self.assertEqual(fingerprint(e),j["fingerprint"])
                self.assertEqual(db.execute("SELECT bfit_account.candidate_apply_scope_delta(%s,%s,%s) raw",(a,Jsonb(e),r)).fetchone()["raw"],b)
                for bad in (dict(e,scope="wrong"),dict(e,remove=e["remove"]+1),dict(e,nextDigest="0"*64),dict(e,extra=True)):
                    self.assertIsNone(db.execute("SELECT bfit_account.candidate_apply_scope_delta(%s,%s,%s) raw",(a,Jsonb(bad),r)).fetchone()["raw"])
                if e["key"]==weekend:
                    self.assertEqual(db.execute("SELECT bfit_account.qa_weekend_delta(%s,%s,%s) e",(a,b,r)).fetchone()["e"],e)
            # Verify the new SQL chain reader against every immutable prior revision.
            initial=dict(revision=1,digest=raw_digest(seed),rows=seed)
            events=[dict(revision=j["event"]["revision"],baseDigest=j["event"]["baseDigest"],nextDigest=j["event"]["nextDigest"],fingerprint=j["fingerprint"],body=j["event"]) for j in js]
            def recover(a,es,target):
                return db.execute("SELECT bfit_account.candidate_recover_scope_chain(%s,%s,%s) raw",(Jsonb(a),Jsonb(es),target)).fetchone()["raw"]
            self.assertEqual(recover(initial,[],1),compact(seed))
            for i,q in enumerate(cases,1):
                self.assertEqual(recover(initial,events[:i],i+1),q["next"])
            self.assertIsNone(recover(initial,events[1:],10))
            self.assertIsNone(recover(initial,[events[1],events[0],*events[2:]],10))
            self.assertIsNone(recover(dict(initial,digest="0"*64),events,10))
            self.assertIsNone(recover(initial,[dict(events[0],fingerprint="0"*64),*events[1:]],10))
            self.assertIsNone(recover(initial,events,17))
            self.assertIsNone(recover(initial,events,9))
            self.assertIsNone(db.execute("SELECT bfit_account.candidate_scope_delta(%s,%s,16) e",(compact(seed),compact(rows))).fetchone()["e"])
            self.assertIsNone(db.execute("SELECT bfit_account.candidate_scope_delta(%s,%s,17) e",(cases[0]["old"],cases[0]["next"])).fetchone()["e"])
