"""Attended local provisioning candidate: keys are born revoked.
No entrypoint; no activation or consent changes. Never use hosted SQL tools or
CI with real material. Separate custody approval and runtime probe required.
"""
import hashlib
from bounded_qa_operator_core import Lease,Hold,require,PREFIX
from bounded_qa_activation_db import ActivationDB
from bounded_qa_runtime_retirement import RuntimeRetirement,ALL,MODE
from bounded_qa_provider_readback import PUBLIC

GENERATE="""INSERT INTO bfit_mixed_key_fixture.keyring
 (kid,material,issue_from,issue_until,verify_until,revoked,purpose)
 VALUES (%s,extensions.gen_random_bytes(32),%s,%s,%s,true,%s)
 RETURNING material"""

class Provisioner:
    def __init__(self,db,runtime,custody_check,bind_commitments):
        require(isinstance(db,ActivationDB) and isinstance(runtime,RuntimeRetirement) and db.lease==runtime.lease,"one lease")
        require(callable(custody_check) and callable(bind_commitments),"separate custody and proof callbacks")
        self.db=db;self.runtime=runtime;self.lease=db.lease
        self.custody_check=custody_check;self.bind_commitments=bind_commitments
        self.attempted=False
    def __call__(self,lease,record_attempt):
        require(lease==self.lease and not self.attempted,"single provisioning attempt")
        require(record_attempt==self.runtime.record_attempt,"ownership callback")
        require(self.db.session.verify() is True and self.runtime.baseline is not None,"exclusive baseline")
        require(self.custody_check(lease) is True,"active-key custody not qualified")
        require(not (self.runtime._inventory()&ALL),"namespace occupied")
        self.attempted=True
        material=[];values={}
        def generate():
            self.db._account_lock()
            require(self.db._state()[1] is False,"consent must remain off")
            gate,keys=self.db._rows()
            require(not gate and not keys,"database namespace occupied")
            for kid,purpose in ((lease.append_kid,"advanced-append"),(lease.transition_kid,"mixed-transition")):
                # No material in SQL text or bind parameters. The result remains
                # exclusively in the attended local process; never print rows.
                row=self.db.db.execute(GENERATE,(kid,lease.start,lease.issue_until,lease.deadline,purpose)).fetchone()
                require(isinstance(row,tuple) and len(row)==1 and isinstance(row[0],(bytes,bytearray,memoryview)) and len(row[0])==32,"key generation")
                material.append(bytearray(row[0]))
            require(all(any(x) for x in material) and material[0]!=material[1],"distinct keys")
            return True
        try:
            require(self.db._tx(True,generate) is True,"revoked generation")
            def confirm():
                gate,keys=self.db._rows()
                return not gate and len(keys)==2 and all(k[5] for k in keys) and self.db._state()[1] is False
            require(self.db._tx(False,confirm) is True,"born-revoked state")
            commitments=tuple(hashlib.sha256(x).hexdigest() for x in material)
            require(self.bind_commitments(lease,*commitments) is True,"runtime proof binding")
            require(self.db.session.verify() is True and self.custody_check(lease) is True,"custody changed")
            values.update({PREFIX+"PUBLISHABLE_KEY":PUBLIC,PREFIX+"ACCOUNT":lease.account,
              PREFIX+"SUBJECT":lease.subject,PREFIX+"PRIVACY_REVIEW":"disabled",
              PREFIX+"APPEND_KID":lease.append_kid,PREFIX+"TRANSITION_KID":lease.transition_kid,
              PREFIX+"WRITE_FROM_MS":str(lease.start),PREFIX+"WRITE_UNTIL_MS":str(lease.issue_until),
              PREFIX+"APPEND_KEY_HEX":material[0].hex(),PREFIX+"TRANSITION_KEY_HEX":material[1].hex()})
            # Stage all settings except MODE. Missing mode is fail-closed.
            record_attempt(values.keys())
            try:self.runtime.api.create(values)
            except Exception:raise Hold("secret staging outcome unknown; retire without retry") from None
            require((self.runtime._inventory()&ALL)==set(values),"staging metadata mismatch")
            require(self.runtime.probe("disabled") is True,"staged runtime must remain disabled")
            require(self.db._tx(False,confirm) is True and self.custody_check(lease) is True,"revocation or custody changed")
            # This loads a signer in the isolated runtime but both database keys
            # remain revoked and the gate is absent. No writes are admitted.
            record_attempt((MODE,))
            try:self.runtime.api.create({MODE:"qa-write"})
            except Exception:raise Hold("mode staging outcome unknown; retire without retry") from None
            require((self.runtime._inventory()&ALL)==ALL,"complete metadata")
            require(self.runtime.probe("qa-write") is True,"exact runtime readiness")
            require(self.db._tx(False,confirm) is True,"database must remain closed")
            return True
        finally:
            for x in material:x[:]=bytes(len(x))
            material.clear();values.clear()
