"""Synthetic local journal tests; no credentials or network."""
from pathlib import Path
import tempfile,json
from bounded_qa_operator_core import Lease,Head,Hold
from bounded_qa_runtime_retirement import RuntimeRetirement,ALL,MODE
from bounded_qa_recovery_journal import RecoveryJournal
a="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";s="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
l=Lease.plan(a,s,Head(2,0,"1"*64),1796950000000,240000,"a"*24)
class API:
    def names(self):return set()
n=0
def check(v):
    global n
    assert v;n+=1
def hold(f):
    try:f()
    except (Hold,OSError):check(True)
    else:raise AssertionError("failed open")
with tempfile.TemporaryDirectory() as tmp:
    p=Path(tmp)/"journal.jsonl";j=RecoveryJournal(p,l)
    r=RuntimeRetirement(API(),l,lambda:True,lambda _:True,lambda _:True,journal=j)
    check(r.begin());check(j.started)
    hold(lambda:RecoveryJournal(p,l).begin())
    hold(lambda:r.record_attempt(["OTHER"]))
    r.record_attempt([MODE]);check(j.owned==r.owned=={MODE})
    records=[json.loads(line) for line in p.read_text().splitlines()]
    check(records[0]["lease"]==l.metadata() and records[1]=={"event":"attempt","names":[MODE]})
    check(a not in p.read_text() and s not in p.read_text() and l.baseline.digest not in p.read_text())
    # Ambiguous management call leaves attempted names on disk.
    r.record_attempt(ALL-{MODE});check(j.owned==r.owned==ALL)
    check(len(p.read_text().splitlines())==3 and not j.finished)
    j.finish("RETIRED_READ_ONLY");check(j.finished)
    hold(lambda:r.record_attempt([MODE]));check(len(p.read_text().splitlines())==4)
    p2=Path(tmp)/"broken.jsonl";j2=RecoveryJournal(p2,l);r2=RuntimeRetirement(API(),l,lambda:True,lambda _:True,lambda _:True,journal=j2)
    check(r2.begin());p2.unlink()
    hold(lambda:r2.record_attempt([MODE]));check(not r2.owned)
    p3=Path(tmp)/"occupied.jsonl";p3.write_text("existing")
    r3=RuntimeRetirement(API(),l,lambda:True,lambda _:True,lambda _:True,journal=RecoveryJournal(p3,l))
    hold(r3.begin);check(r3.baseline is None and p3.read_text()=="existing")
print(f"BOUNDED_QA_RECOVERY_JOURNAL_PASS; assertions={n}; local_only=true; recovery_authority=false")
