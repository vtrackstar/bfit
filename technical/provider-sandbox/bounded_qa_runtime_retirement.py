"""Restricted local runtime retirement candidate; no signer provisioning.
The API is the already reviewed local SecretAPI. Caller must supply a verified
exclusive session and database denial callback. No executable CLI.
"""
from bounded_qa_operator_core import Lease,Hold,require,SIGNING_NAMES,CONTEXT_NAMES,PREFIX

ALL=frozenset(SIGNING_NAMES+CONTEXT_NAMES)
SIGN=frozenset(SIGNING_NAMES)
CONTEXT=frozenset(CONTEXT_NAMES)
MODE=PREFIX+"MODE"
PRIVACY=PREFIX+"PRIVACY_REVIEW"

class RuntimeRetirement:
    def __init__(self,api,lease,session_check,db_denial,probe,journal=None):
        require(isinstance(lease,Lease) and all(callable(f) for f in (session_check,db_denial,probe)),"retirement scope")
        self.api=api;self.lease=lease;self.session_check=session_check
        self.db_denial=db_denial;self.probe=probe
        self.baseline=None;self.owned=set();self.mode=None
        if journal is not None:
            from bounded_qa_recovery_journal import RecoveryJournal
            require(isinstance(journal,RecoveryJournal) and journal.lease==lease,"journal scope")
        self.journal=journal
    def _check_session(self):
        require(self.session_check() is True,"exclusive session lost")
    def _safe(self,lease):
        require(lease==self.lease,"lease mismatch")
        self._check_session()
        require(self.db_denial(lease) is True,"database denial unconfirmed")
        require(self.baseline is not None,"no ownership baseline")
    def _names(self):
        try:
            names=self.api.names()
            require(isinstance(names,set) and all(isinstance(n,str) for n in names),"invalid secret metadata")
            require(not any(n.startswith(PREFIX) and n not in ALL for n in names),"unknown QA configuration")
            require(not any(n.startswith("BFIT_MIXED_TRANSPORT_TEST_") for n in names),"canary residue")
            return names
        except Hold:raise
        except Exception:raise Hold("secret metadata unavailable") from None
    def begin(self):
        self._check_session()
        require(self.baseline is None,"baseline already captured")
        names=self._names()
        require(not (names&ALL),"QA namespace occupied")
        if self.journal is not None:self.journal.begin()
        self.baseline=frozenset(names)
        return True
    def record_attempt(self,names):
        # Called BEFORE a separately qualified create. No secret values accepted.
        self._check_session()
        require(self.baseline is not None,"no ownership baseline")
        names=set(names)
        require(names and names<=ALL and not names&self.baseline,"unowned secret name")
        require(not (self._names()&ALL)-self.owned,"unexpected QA names")
        if self.journal is not None:self.journal.attempt(names)
        self.owned.update(names)
    def _inventory(self):
        names=self._names()
        require(not (names&ALL)-self.owned,"unowned QA name")
        return names
    def _set_retired_mode(self,lease,mode,review=False,review_gate=None):
        self._safe(lease)
        require(mode in ("read-only","disabled"),"retirement only")
        require(type(review) is bool and (not review or (mode=="read-only" and callable(review_gate) and review_gate(lease) is True)),"restore review scope unconfirmed")
        names=self._inventory()
        if mode=="read-only":
            require(CONTEXT<=self.owned and CONTEXT<=names,"recovery context unavailable")
        else:
            # If preparation never created a mode, prove disabled without writing.
            if MODE not in names:
                require(self.probe("disabled") is True,"disabled runtime unconfirmed")
                self.mode="disabled";return True
        require(MODE in self.owned and MODE in names,"mode ownership")
        values={MODE:mode}
        if PRIVACY in self.owned and PRIVACY in names:values[PRIVACY]="enabled" if review else "disabled"
        # Write gate and keys are independently denied before any environment
        # modification. Do not infer runtime adoption from metadata alone.
        try:self.api.create(values)
        except Exception:raise Hold("mode update ambiguous; inspect, no automatic retry") from None
        require(self.probe("read-only-review" if review else mode) is True,"runtime mode unconfirmed")
        self.mode=mode
        return True
    def enter_read_only_review(self,lease,review_gate):return self._set_retired_mode(lease,"read-only",True,review_gate)
    def switch_read_only(self,lease):return self._set_retired_mode(lease,"read-only")
    def disable_runtime(self,lease):return self._set_retired_mode(lease,"disabled")
    def remove_exact_owned_names(self,names):
        self._safe(self.lease)
        names=set(names)
        require(self.mode in ("read-only","disabled") and names<=self.owned,"cleanup ownership")
        require(self.mode!="read-only" or not names&CONTEXT,"recovery context must remain")
        present=names&self._inventory()
        if present:
            try:self.api.remove(tuple(sorted(present)))
            except Exception:raise Hold("secret removal ambiguous; inspect, no automatic retry") from None
        require(not (names&self._inventory()),"secret residue")
        return True
    def verify_secret_absence(self,names):
        self._safe(self.lease)
        names=set(names)
        require(names<=self.owned,"cleanup ownership")
        return not names&self._inventory()
