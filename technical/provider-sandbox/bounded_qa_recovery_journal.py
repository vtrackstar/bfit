"""Nonsecret append-only ownership evidence. Never authorizes cleanup or replay.
A crash leaves an inspectable record; an incomplete or ambiguous record is HOLD.
Use a private local directory on an attended machine, not shared/cloud storage.
"""
import json,os
from pathlib import Path
from bounded_qa_operator_core import Lease,require,SIGNING_NAMES,CONTEXT_NAMES
ALL=frozenset(SIGNING_NAMES+CONTEXT_NAMES)
class RecoveryJournal:
    def __init__(self,path,lease):
        require(isinstance(lease,Lease),"journal scope")
        self.path=Path(path);self.lease=lease;self.owned=set();self.started=False;self.finished=False
    def _write(self,value,create=False):
        raw=(json.dumps(value,sort_keys=True,separators=(",",":"))+"\n").encode("ascii")
        flags=os.O_WRONLY|os.O_APPEND
        if create:flags|=os.O_CREAT|os.O_EXCL
        if hasattr(os,"O_NOFOLLOW"):flags|=os.O_NOFOLLOW
        fd=os.open(self.path,flags,0o600)
        try:
            require(os.write(fd,raw)==len(raw),"journal short write")
            os.fsync(fd)
        finally:os.close(fd)
    def begin(self):
        require(not self.started and not self.finished,"journal already used")
        # No account/subject, key values, commitments, token, history or passwords.
        self._write({"event":"begin","version":1,"lease":self.lease.metadata()},True)
        self.started=True
    def attempt(self,names):
        names=set(names)
        require(self.started and not self.finished and names and names<=ALL,"journal ownership")
        self._write({"event":"attempt","names":sorted(names)})
        self.owned.update(names)
    def finish(self,retired):
        require(self.started and not self.finished and retired in ("RETIRED_READ_ONLY","RETIRED_DISABLED"),"journal outcome")
        self._write({"event":"verified-retirement","outcome":retired})
        self.finished=True
