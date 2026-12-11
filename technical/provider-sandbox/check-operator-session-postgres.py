"""Disposable CI-only PostgreSQL lock semantics; no BFit provider access."""
import os, subprocess, select, sys
from bounded_qa_operator_session import LOCK, LOCK_HELD

assert os.environ.get("CI")=="true" and os.environ.get("PGHOST")=="127.0.0.1"
assert os.environ.get("PGDATABASE")=="bfit_operator_ci"
class Session:
    def __init__(self):
        self.p=subprocess.Popen(["psql","-X","-qAt","--no-password","--set=ON_ERROR_STOP=1"],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,bufsize=1)
    def query(self,sql):
        self.p.stdin.write(sql+";\n");self.p.stdin.flush()
        if not select.select([self.p.stdout],[],[],8)[0]:raise AssertionError("CI query deadline")
        line=self.p.stdout.readline().strip()
        if not line:raise AssertionError("CI query response missing")
        return line
    def close(self):
        if self.p.poll() is None:
            try:self.p.stdin.write("\\q\n");self.p.stdin.flush();self.p.wait(timeout=3)
            except Exception:self.p.kill();self.p.wait(timeout=3)
a=Session();b=Session();n=0
def check(ok):
    global n
    assert ok
    n+=1
try:
    lock=f"{LOCK[0]},{LOCK[1]}"
    pid=a.query("SELECT pg_backend_pid()")
    check(a.query("BEGIN READ ONLY; SELECT pg_try_advisory_lock("+lock+")")=="t")
    check(a.query("ROLLBACK; "+LOCK_HELD)==pid+"|t")
    check(b.query("SELECT pg_try_advisory_lock("+lock+")")=="f")
    check(a.query("BEGIN READ ONLY; "+LOCK_HELD)==pid+"|t")
    check(a.query("ROLLBACK; "+LOCK_HELD)==pid+"|t")
    check(a.query("BEGIN READ ONLY; SELECT pg_advisory_unlock("+lock+")")=="t")
    check(a.query(LOCK_HELD)==pid+"|f")
    check(a.query("ROLLBACK; "+LOCK_HELD)==pid+"|f")
    check(b.query("SELECT pg_try_advisory_lock("+lock+")")=="t")
    check(b.query("SELECT pg_advisory_unlock("+lock+")")=="t")
    check(a.query("SELECT pg_try_advisory_lock("+lock+")")=="t")
    check(a.query("SELECT pg_advisory_unlock("+lock+")")=="t")
finally:
    a.close();b.close()
print(f"BOUNDED_QA_POSTGRES_SESSION_PASS; assertions={n}; disposable_pg=true; hosted=false")
