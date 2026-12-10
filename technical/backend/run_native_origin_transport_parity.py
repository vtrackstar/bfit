"""CI-only exact native-origin transport comparison. No hosted database access.
Compare the original Python native continuity codec, JS raw codec and candidate
SQL codec; reconstruct every historical revision in an outer rollback.
"""
import json,os,subprocess,sys
from psycopg.types.json import Jsonb
from .store import connect
from .contracts import require
from .history_delta_rehearsal import event
from .history_shadow_rehearsal import fingerprint
from .nine_family_server_preflight import raw_digest
from .test_all_scope_delta_transport_candidate import ROOT,compact,definition

def run():
    require(os.environ.get("CI")=="true" and os.environ.get("BFIT_NATIVE_ORIGIN_TRANSPORT")=="1","isolated parity only")
    raw=sys.stdin.buffer.read(8000001)
    require(len(raw)<=8000000,"bounded native fixture")
    cases=json.loads(raw)
    require(type(cases) is list and len(cases)==10,"ten native transitions required")
    prior=None;expected=[];scopes=set();inputs=[]
    for i,c in enumerate(cases,2):
        require(type(c) is dict and set(c)=={"old","next","revision","scope"} and c["revision"]==i,"contiguous native revisions required")
        old,new=c["old"],c["next"]
        require(prior is None or prior==old,"exact previous rows required")
        e=event(old,new,i)
        require(e["scope"]==c["scope"],"native scope mismatch")
        expected.append(dict(event=e,fingerprint=fingerprint(e)))
        scopes.add(e["scope"]);prior=new
        inputs.append(dict(old=compact(old),next=compact(new),revision=i))
    require(len(scopes)==9,"all scopes required")
    p=subprocess.run(["node",str(ROOT/"all-scope-delta-parity.fixture.mjs")],input=compact(inputs),text=True,capture_output=True,timeout=45)
    require(p.returncode==0 and len(p.stdout.encode())<=4000000,"portable codec unavailable")
    require(json.loads(p.stdout)==expected,"Python/JavaScript native delta mismatch")
    initial=dict(revision=1,digest=raw_digest(cases[0]["old"]),rows=cases[0]["old"])
    events=[];denials=0
    with connect() as db,db.transaction(force_rollback=True):
        db.execute("SET LOCAL statement_timeout = '15s'")
        db.execute("CREATE SCHEMA bfit_account")
        for name,source in (("qa_canonical_nine","bfit_admitted_qa_history_first_link-applied-20261210065910.sql"),("qa_delta_fingerprint","bfit_admitted_qa_history_increment-applied-20261210071819.sql"),("qa_weekend_delta","bfit_admitted_qa_history_increment-applied-20261210071819.sql")):
            db.execute(definition(source,name))
        db.execute((ROOT/"candidates/all_scope_delta_transport_candidate.sql").read_text())
        def recover(anchor,chain,rev):
            return db.execute("SELECT bfit_account.candidate_recover_scope_chain(%s,%s,%s) raw",(Jsonb(anchor),Jsonb(chain),rev)).fetchone()["raw"]
        require(recover(initial,[],1)==inputs[0]["old"],"anchor recovery mismatch")
        for q,x in zip(inputs,expected):
            a,b,r=q["old"],q["next"],q["revision"]
            e=db.execute("SELECT bfit_account.candidate_scope_delta(%s,%s,%s) e",(a,b,r)).fetchone()["e"]
            require(e==x["event"],"native PostgreSQL delta mismatch")
            require(db.execute("SELECT bfit_account.qa_delta_fingerprint(%s) h",(Jsonb(e),)).fetchone()["h"]==x["fingerprint"],"native fingerprint mismatch")
            if e["key"]=="bfit-weekend-warrior-v1":
                require(db.execute("SELECT bfit_account.qa_weekend_delta(%s,%s,%s) e",(a,b,r)).fetchone()["e"]==e,"legacy native delta mismatch")
            events.append(dict(revision=r,baseDigest=e["baseDigest"],nextDigest=e["nextDigest"],fingerprint=x["fingerprint"],body=e))
            require(recover(initial,events,r)==b,"native chain recovery mismatch")
            for bad in (dict(e,scope="wrong"),dict(e,nextDigest="0"*64),dict(e,extra=True)):
                require(db.execute("SELECT bfit_account.candidate_apply_scope_delta(%s,%s,%s) raw",(a,Jsonb(bad),r)).fetchone()["raw"] is None,"tampered delta accepted")
                denials+=1
        for i,q in enumerate(inputs,2):
            require(recover(initial,events[:i-1],i)==q["next"],"older native history changed")
        for a,es,r in ((dict(initial,digest="0"*64),events,11),(initial,events[1:],11),(initial,[events[1],events[0],*events[2:]],11),(initial,events,17)):
            require(recover(a,es,r) is None,"invalid native chain accepted")
            denials+=1
    with connect() as db:
        require(db.execute("SELECT to_regnamespace('bfit_account') AS n").fetchone()["n"] is None,"candidate schema not rolled back")
    print(compact(dict(status="native-origin-transport-parity",scopes=9,transitions=10,recoveredRevisions=11,denials=denials,rolledBack=True,hostedWriteEnabled=False,releaseAdmission=False)))

if __name__=="__main__":
    try:run()
    except Exception:
        # No raw workout payload or SQL parameter in logs.
        raise SystemExit("native-origin transport parity failed") from None
