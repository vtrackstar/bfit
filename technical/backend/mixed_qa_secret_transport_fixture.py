"""Synthetic PG17 secure-delivery rehearsal. No real provider calls.
Only database-generated revoked keys, no key bytes supplied as SQL parameters.
A local operator transport will require verified TLS and official secrets API.
"""
import hashlib,hmac,json
from .advanced_shared_deployment_gate_fixture import local
from .mixed_qa_key_lifecycle_fixture import KEYRING,DOMAINS,PIN

INSERT_REVOKED = """
WITH t AS (SELECT floor(extract(epoch from clock_timestamp())*1000)::bigint AS now)
INSERT INTO bfit_mixed_key_fixture.keyring
 (kid,material,issue_from,issue_until,verify_until,revoked,purpose)
SELECT %s,extensions.gen_random_bytes(32),now,now+60000,now+90000,true,%s FROM t
RETURNING material
"""
NAMES=("BFIT_MIXED_TRANSPORT_TEST_APPEND","BFIT_MIXED_TRANSPORT_TEST_TRANSITION")
KIDS=("fixture-transport-append","fixture-transport-transition")
PURPOSES=("advanced-append","mixed-transition")

class Hold(Exception): pass
class MockSecretStore:
    """No network or file writes. Models named official secret-store actions."""
    def __init__(self, fault=None, existing=None):
        self.values=dict(existing or {})
        self.fault=fault
        self.attempted=False
    def names(self):return set(self.values)
    def create(self,values):
        self.attempted=True
        if self.fault=="before":raise Hold("store before")
        self.values.update(values)
        if self.fault=="after":raise Hold("store ambiguous")
    def remove(self,names):
        if self.fault=="cleanup":raise Hold("store cleanup")
        for n in names:self.values.pop(n,None)

def transfer_rehearsal(db,store):
    """Caller owns rollback transaction and restricted local-only guard.
    No admission row, enabled consent or runtime MODE change. Keys are
    born revoked, and remain revoked throughout delivery, even if interrupted.
    """
    local(db)
    if any(n in store.names() for n in NAMES):raise Hold("namespace occupied")
    if db.execute("SELECT count(*) FROM "+KEYRING).fetchone()[0]!=0:raise Hold("keyring occupied")
    if db.execute("SELECT count(*) FROM bfit_mixed_gate_fixture.admission").fetchone()[0]!=0:raise Hold("gate occupied")
    keys=[]
    attempted=False
    try:
        for kid,purpose in zip(KIDS,PURPOSES):
            keys.append(bytes(db.execute(INSERT_REVOKED,(kid,purpose)).fetchone()[0]))
        if any(len(k)!=32 or k==bytes(32) for k in keys) or keys[0]==keys[1]:raise Hold("material shape")
        for kid,purpose,key in zip(KIDS,PURPOSES,keys):
            now=db.execute("SELECT floor(extract(epoch from clock_timestamp())*1000)::bigint").fetchone()[0]
            raw=json.dumps(dict(purpose=purpose,build=PIN,kid=kid,issuedAt=now,expiresAt=now+15000),separators=(",",":"))
            tag=hmac.new(key,(DOMAINS[purpose]+"\n"+raw).encode(),hashlib.sha256).hexdigest()
            assert not db.execute("SELECT bfit_mixed_key_fixture.verify_append(%s,%s)",(raw,tag)).fetchone()[0]
        attempted=True
        store.create(dict(zip(NAMES,(k.hex() for k in keys))))
        if not set(NAMES)<=store.names():raise Hold("store incomplete")
        # Verify exact stored byte parity in synthetic mock only; do not list
        # real provider secret values in a future operator implementation.
        if any(store.values[n]!=k.hex() for n,k in zip(NAMES,keys)):raise Hold("store mismatch")
    finally:
        # DB keys never authorized; remove only exact IDs/purposes, not any
        # unrelated credential, and attempt cleanup even if API outcome unknown.
        db.execute("DELETE FROM "+KEYRING+" WHERE revoked AND (kid,purpose) IN ((%s,%s),(%s,%s))",(KIDS[0],PURPOSES[0],KIDS[1],PURPOSES[1]))
        if attempted:
            store.remove(NAMES)
            if set(NAMES)&store.names():raise Hold("store residue")
    assert db.execute("SELECT count(*) FROM "+KEYRING).fetchone()[0]==0

def qualify_transport(db,admin):
    local(db)
    if admin!="fixture_package_admin":raise Hold("modeled admin only")
    for fault in (None,"before","after","cleanup"):
        store=MockSecretStore(fault,{"UNRELATED":"synthetic"})
        with db.transaction(force_rollback=True):
            db.execute("SET SESSION AUTHORIZATION "+admin)
            try:
                try:transfer_rehearsal(db,store)
                except Hold:
                    assert fault is not None
                else:assert fault is None
                assert db.execute("SELECT count(*) FROM "+KEYRING).fetchone()[0]==0
                assert db.execute("SELECT count(*) FROM bfit_mixed_gate_fixture.admission").fetchone()[0]==0
                assert store.values["UNRELATED"]=="synthetic"
                if fault=="cleanup":
                    assert set(NAMES)<=store.names()
                    # Recovery requires another explicit cleanup attempt.
                    store.fault=None;store.remove(NAMES)
                assert not set(NAMES)&store.names()
            finally:db.execute("RESET SESSION AUTHORIZATION")
    store=MockSecretStore(existing={NAMES[0]:"preexisting"})
    with db.transaction(force_rollback=True):
        try:transfer_rehearsal(db,store)
        except Hold:pass
        else:raise AssertionError("occupied secret namespace admitted")
        assert not store.attempted and store.values[NAMES[0]]=="preexisting"
    assert db.execute("SELECT count(*) FROM "+KEYRING).fetchone()[0]==0
    print("MIXED_QA_REVOKED_SECRET_TRANSPORT_PASS; server_generated=true; no_secret_sql_parameters=true; mock_store=true; ambiguous_cleanup=true; no_authority=true")
