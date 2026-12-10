"""Pure transport contract tests; no network, credentials, or database."""
import hashlib,unittest,copy,os
from unittest.mock import patch
from contextlib import contextmanager
from types import SimpleNamespace
from psycopg.pq import TransactionStatus
from .hosted_private_entry_candidate import append_reviewed,read_receipt,APPEND,RECEIPT,ROLE,HOLD
from .hosted_restricted_connection_candidate import SETTINGS

A="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
S="44444444-4444-4444-8444-444444444444"
U="11111111-1111-4111-8111-111111111111"
PAYLOAD='[["fictional","{}"]]'
DIGEST=hashlib.sha256(PAYLOAD.encode()).hexdigest()
T={"kid":"fixture-entry","ticket":{"tag":"a"*64,"envelope":dict(subject=U,session=S,account=A,intent="intent-1",expectedRevision=1,baseDigest="b"*64,candidateDigest=DIGEST,scope="restored-weekend-completed-append-v1",identityRevision=1,consentRevision=1,epoch=1,validatorSeal="c"*64,issuedAt=1000,expiresAt=31000)}}

class Cursor:
    def __init__(self,rows):self.rows=rows;self.index=0
    def fetchone(self):
        if self.index>=len(self.rows):return None
        row=self.rows[self.index];self.index+=1;return row
    def __iter__(self):return iter(self.rows)

class FakeDB:
    def __init__(self,status="fixture-committed"):
        self.prepare_threshold=None;self.autocommit=True
        self.info=SimpleNamespace(transaction_status=TransactionStatus.IDLE,dbname='bfit_synthetic',host='127.0.0.1')
        self.identity=dict(role=ROLE,login=ROLE,elevated=False,member=False)
        self.settings=dict(SETTINGS)
        self.value=dict(status=status,revision=2,digest=DIGEST,releaseAdmission=False)
        self.calls=[];self.committed=False;self.rolled_back=False;self.duplicate=False;self.pending_effect=0;self.durable_effect=0;self.commit_lost=False
    @contextmanager
    def transaction(self,*,force_rollback=False):
        try:
            yield
        except BaseException:
            self.rolled_back=True;self.pending_effect=0;raise
        else:
            if force_rollback:self.rolled_back=True;self.pending_effect=0
            else:
                self.committed=True;self.durable_effect+=self.pending_effect;self.pending_effect=0
                if self.commit_lost:raise ConnectionError('fictional acknowledgement lost')
    def execute(self,statement,args=None):
        self.calls.append((statement,args))
        if statement.startswith("SET LOCAL "):return Cursor([])
        if "FROM pg_roles r" in statement:return Cursor([self.identity])
        if "FROM pg_settings" in statement:return Cursor([dict(name=k,setting=v) for k,v in self.settings.items()])
        if statement in (APPEND,RECEIPT):
            self.pending_effect+=1 # deliberately simulate an unexpected mutation even on receipt/hold
            return Cursor([dict(result=self.value)]*(2 if self.duplicate else 1))
        raise AssertionError("unexpected SQL")

class HostedPrivateEntryTest(unittest.TestCase):
    @patch.dict(os.environ,{'CI':'true'})
    def test_fixed_calls_and_holds(self):
        def call(db,ticket=T,account=A,intent="intent-1",revision=1,payload=PAYLOAD,**kw):
            return append_reviewed(db,ticket,account,intent,revision,payload,**kw)
        d=FakeDB();self.assertEqual(call(d),HOLD);self.assertEqual(d.calls,[])
        d=FakeDB();self.assertEqual(call(d,fixture=True),d.value);self.assertTrue(d.committed)
        self.assertEqual(d.calls[-1][0],APPEND);self.assertEqual(d.calls[-1][1][1:],(A,"intent-1",1,PAYLOAD))
        d=FakeDB("fixture-replay-noop");self.assertEqual(read_receipt(d,T,A,"intent-1",2,DIGEST,fixture=True),d.value)
        self.assertEqual(d.calls[-1][0],RECEIPT);self.assertTrue(d.rolled_back);self.assertEqual(d.durable_effect,0)
        denials=0
        def deny(**kw):
            nonlocal denials
            d=FakeDB();self.assertEqual(call(d,fixture=True,**kw),HOLD);self.assertEqual(d.calls,[]);denials+=1
        for args in (dict(account="wrong"),dict(intent="x';DROP TABLE x;--"),dict(revision=True),dict(revision=16),dict(payload=""),dict(payload="x"*262145),dict(payload="different"),dict(payload="\x00"),dict(payload="\ud800")):deny(**args)
        for k,v in (("account",U),("subject","bad"),("expectedRevision",True),("candidateDigest","0"*64),("issuedAt",True),("expiresAt",31001),("epoch",0),("scope","x"*97),("scope","unqualified-scope")):
            t=copy.deepcopy(T);t["ticket"]["envelope"][k]=v;deny(ticket=t)
        for k,v in (("kid","wrong key"),("extra",True)):
            t=copy.deepcopy(T);t[k]=v;deny(ticket=t)
        for change in ("prepare","nested","autocommit","role","member","elevated","settings","result","hold","duplicate","foreign-db","foreign-host","boolean-admission"):
            d=FakeDB()
            if change=="prepare":d.prepare_threshold=5
            elif change=="nested":d.info.transaction_status=TransactionStatus.INTRANS
            elif change=="autocommit":d.autocommit=False
            elif change=="role":d.identity["role"]="postgres"
            elif change=="member":d.identity["member"]=True
            elif change=="elevated":d.identity["elevated"]=True
            elif change=="settings":d.settings["log_statement"]="all"
            elif change=="result":d.value["digest"]="0"*64
            elif change=="hold":d.value=dict(HOLD)
            elif change=="duplicate":d.duplicate=True
            elif change=="foreign-db":d.info.dbname="postgres"
            elif change=="foreign-host":d.info.host="not-local.invalid"
            else:d.value["releaseAdmission"]=0
            self.assertEqual(call(d,fixture=True),HOLD);self.assertFalse(d.committed);denials+=1
            if change in ("result","hold","duplicate","boolean-admission"):self.assertTrue(d.rolled_back);self.assertEqual(d.durable_effect,0)
            else:self.assertFalse(any(s==APPEND for s,_ in d.calls))
        self.assertEqual(denials,33)
        print("HOSTED_PRIVATE_ENTRY_TRANSPORT_FIXTURE_PASS; denials=33; fixed_sql=true; hold_rollback=true; receipt_rollback=true; network=false; release_admission=false")

    @patch.dict(os.environ,{'CI':'true'})
    def test_commit_acknowledgement_unknown(self):
        d=FakeDB();d.commit_lost=True
        self.assertEqual(append_reviewed(d,T,A,"intent-1",1,PAYLOAD,fixture=True),HOLD)
        self.assertEqual(d.durable_effect,1)
        self.assertEqual(sum(s==APPEND for s,_ in d.calls),1)
        # No second append or misleading success after ambiguous commit.
        print("HOSTED_PRIVATE_ENTRY_UNKNOWN_COMMIT_FIXTURE_PASS; no_automatic_retry=true; network=false; release_admission=false")
