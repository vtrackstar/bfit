"""No provider calls; mock DB and official secret-store transport."""
import importlib.util,pathlib,contextlib,io
spec=importlib.util.spec_from_file_location("canary",pathlib.Path(__file__).with_name("local-revoked-secret-canary.py"))
c=importlib.util.module_from_spec(spec);spec.loader.exec_module(c)
class Row:
    def __init__(self,v):self.v=v
    def fetchone(self):return self.v
class DB:
    def __init__(self,dormant=True):self.keys=[];self.dormant=dormant
    def execute(self,q,args=()):
        if "pg_try_advisory_xact_lock" in q:return Row((True,))
        if "pg_get_functiondef" in q:return Row((c.GATE_SEAL,c.RESTORE_SEAL,c.VERIFIER_SEAL))
        if "SELECT subject::text" in q:return type("Rows",(),{"fetchall":lambda self:[("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",)]})()
        if q.startswith("SELECT floor(extract"):return Row((1796950000000,))
        if "bfit_mixed_gate_fixture.admission" in q:return Row((0,0,0,0,0) if self.dormant else (1,0,0,0,0))
        if "gen_random_bytes" in q:
            assert "true,%s" in q and len(args)==2 and args[1] in c.PURPOSES
            self.keys.append(args);return Row((bytes([len(self.keys)])*32,))
        if "WHERE revoked AND kid" in q:return Row((len(self.keys),))
        raise AssertionError("unexpected SQL")
class API:
    def __init__(self,fault=None,existing=()):self.store=set(existing);self.fault=fault;self.created=False
    def names(self):return set(self.store)
    def create(self,values):
        self.created=True
        assert len(values) in (2,3) and all(k.startswith("BFIT_MIXED_TRANSPORT_TEST_") for k in values)
        assert len(set(values.values()))==len(values)
        assert all(len(v)==64 for k,v in values.items() if not k.endswith("_COMMITMENT"))
        if len(values)==3:
            import json,hashlib
            data=json.loads(next(v for k,v in values.items() if k.endswith("_COMMITMENT")))
            assert data["append"]==hashlib.sha256(bytes([1])*32).hexdigest() and data["transition"]==hashlib.sha256(bytes([2])*32).hexdigest() and data["until"]-data["from"]==90000
        if self.fault=="before":raise c.Hold("before")
        self.store.update(values)
        if self.fault=="after":raise c.Hold("after")
    def remove(self,names):
        if self.fault=="cleanup":raise c.Hold("cleanup")
        self.store.difference_update(names)
suffix="0"*24;names,kids=c.identifiers(suffix)
with contextlib.redirect_stdout(io.StringIO()) as captured:
    for fault in (None,"before","after","cleanup"):
        db=DB();api=API(fault,("UNRELATED",))
        try:c.transfer(db,api,suffix)
        except c.Hold:assert fault is not None
        else:assert fault is None
        assert len(db.keys)==2 and "UNRELATED" in api.store
        assert bool(set(names)&api.store)==(fault=="cleanup")
    for fail in (False,True):
        api=API();db=DB();seen=[]
        def runtime(ns):
            assert ns==suffix and len(api.store)==3
            seen.append(ns)
            if fail:raise c.Hold("runtime failure")
        try:c.transfer(db,api,suffix,runtime)
        except c.Hold:assert fail
        else:assert not fail
        assert seen==[suffix] and not api.store
    api=API(existing=(names[0],));db=DB()
    try:c.transfer(db,api,suffix)
    except c.Hold:pass
    else:raise AssertionError("occupied names")
    assert not db.keys and not api.created
    api=API();db=DB(False)
    try:c.transfer(db,api,suffix)
    except c.Hold:pass
    else:raise AssertionError("active gate")
    assert not db.keys and not api.created
    assert "01"*32 not in captured.getvalue() and "02"*32 not in captured.getvalue()
class ReadOnlyDB:
    def __init__(self,fault=None):self.fault=fault
    def execute(self,q):
        assert "INSERT " not in q and "DELETE " not in q and "gen_random_bytes" not in q
        if q.startswith("SHOW"):return Row(("off" if self.fault=="write" else "on",))
        if "pg_get_functiondef" in q:return Row((c.GATE_SEAL,c.RESTORE_SEAL,"0"*64 if self.fault=="pin" else c.VERIFIER_SEAL))
        if "auth.sessions" in q:return Row((0,0,0,0,0,1 if self.fault=="session" else 0))
        if "has_table_privilege" in q:return Row((2 if self.fault=="acl" else 3,))
        raise AssertionError("unexpected SQL")
with contextlib.redirect_stdout(io.StringIO()):
    c.preflight(ReadOnlyDB())
    for fault in ("write","pin","session","acl"):
        try:c.preflight(ReadOnlyDB(fault))
        except c.Hold:pass
        else:raise AssertionError("preflight failed open")
try:c.SecretAPI("sbp_classic_not_allowed")
except c.Hold:pass
else:raise AssertionError("classic token admitted")
print("LOCAL_REVOKED_CANARY_FIXTURE_PASS; mock_only=true; no_credentials=true; no_network=true")
