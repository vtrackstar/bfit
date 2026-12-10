"""Rollback-only raw codec performance and exact Unicode boundary parity.
No native semantic approval or change to the hosted codec.
"""
import copy,json,os,subprocess,time,unittest
from psycopg.types.json import Jsonb
from .store import connect
from .nine_family_server_preflight import KEYS,raw_digest
from .history_shadow_rehearsal import fingerprint
from .test_all_scope_delta_transport_candidate import ROOT,compact,definition

@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN") and os.environ.get("CI")=="true","isolated CI database required")
class BoundedHistoryCodec(unittest.TestCase):
    def test_near_limit_unicode(self):
        keys=sorted(KEYS);key="bfit-50plus-v1";i=keys.index(key)
        seed=[[k,"{}"] for k in keys]
        left="é🏃"*21000;right="水🙂"*17000
        def rows(v):
            r=copy.deepcopy(seed);r[i][1]=compact(dict(note=v));return r
        cases=[]
        for x,y in ((left+"A"+right,left+"B"+right),(left+right,left+"新"+right),(left+"新"+right,left+right),(left+"e\u0301"+right,left+"é"+right),(left+right,left+right+"🏁"),(left+right,"🏁"+left+right)):
            a,b=compact(rows(x)),compact(rows(y))
            self.assertTrue(220000<len(a.encode())<=262144)
            self.assertTrue(220000<len(b.encode())<=262144)
            cases.append(dict(old=a,next=b,revision=16))
        result=subprocess.run(["node",str(ROOT/"all-scope-delta-parity.fixture.mjs")],input=compact(cases),text=True,capture_output=True,timeout=30,check=True)
        expected=json.loads(result.stdout);self.assertEqual(len(expected),len(cases))
        elapsed=[]
        with connect() as db,db.transaction(force_rollback=True):
            db.execute("SET LOCAL statement_timeout='5s'")
            db.execute("CREATE SCHEMA bfit_account")
            for name,src in (("qa_canonical_nine","bfit_admitted_qa_history_first_link-applied-20261210065910.sql"),("qa_delta_fingerprint","bfit_admitted_qa_history_increment-applied-20261210071819.sql")):
                db.execute(definition(src,name))
            db.execute((ROOT/"candidates/all_scope_delta_transport_candidate.sql").read_text())
            for q,j in zip(cases,expected):
                started=time.monotonic()
                e=db.execute("SELECT bfit_account.candidate_scope_delta(%s,%s,%s) e",(q["old"],q["next"],q["revision"])).fetchone()["e"]
                self.assertEqual(e,j["event"]);self.assertEqual(fingerprint(e),j["fingerprint"])
                self.assertEqual(db.execute("SELECT bfit_account.candidate_apply_scope_delta(%s,%s,%s) r",(q["old"],Jsonb(e),16)).fetchone()["r"],q["next"])
                elapsed.append(round((time.monotonic()-started)*1000))
                self.assertIsNone(db.execute("SELECT bfit_account.candidate_apply_scope_delta(%s,%s,%s) r",(q["old"],Jsonb(dict(e,prefix=e["prefix"]+1)),16)).fetchone()["r"])
            base=compact(rows(""))
            overhead=len(base.encode())
            exact=compact(rows("a"*(262144-overhead)))
            self.assertEqual(len(exact.encode()),262144)
            e=db.execute("SELECT bfit_account.candidate_scope_delta(%s,%s,16) e",(base,exact)).fetchone()["e"]
            self.assertIsNotNone(e)
            self.assertEqual(db.execute("SELECT bfit_account.candidate_apply_scope_delta(%s,%s,16) r",(base,Jsonb(e))).fetchone()["r"],exact)
            over=compact(rows("a"*(262145-overhead)))
            self.assertIsNone(db.execute("SELECT bfit_account.candidate_scope_delta(%s,%s,16) e",(base,over)).fetchone()["e"])
            self.assertIsNone(db.execute("SELECT bfit_account.candidate_scope_delta(%s,%s,17) e",(base,exact)).fetchone()["e"])
            print(json.dumps(dict(audit="bounded-history-codec-candidate",unicodeCases=len(cases),denials=8,exactByteCap=262144,revisionCap=16,maxCaseMilliseconds=max(elapsed),statementTimeoutSeconds=5,rawCodecOnly=True,hostedPerformanceQualified=False,releaseAdmission=False)))
