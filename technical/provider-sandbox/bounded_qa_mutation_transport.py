"""Reviewed local QA transport candidate. No CLI, key generation or gate opening.
Only an attended operator may bind a fixed disposable session and reviewed
fictional command plans. No general-purpose write/SQL or automatic retry.
"""
import copy,hashlib,json
from bounded_qa_operator_core import Head,Lease,Hold,require,integer,digest,BATCH,classify_outcome
from bounded_qa_provider_readback import Readback,EDGE,CONTROL,HOLD

def command_seal(commands):
    require(isinstance(commands,list) and 1<=len(commands)<=100 and all(isinstance(x,dict) for x in commands),"command plan shape")
    try:raw=json.dumps(commands,ensure_ascii=False,separators=(",",":"),allow_nan=False).encode()
    except (TypeError,ValueError):raise Hold("command plan invalid") from None
    require(len(raw)<=900000,"command plan bound")
    return hashlib.sha256(raw).hexdigest()

class MutationTransport:
    def __init__(self,readback,lease,plans,scope_check):
        require(isinstance(readback,Readback) and isinstance(lease,Lease),"adapter scope")
        require((readback.account,readback.subject)==(lease.account,lease.subject),"lease identity")
        require(isinstance(plans,dict) and set(plans)=={"transition","append"} and callable(scope_check),"fixed plan")
        fixed={}
        for op,p in plans.items():
            require(isinstance(p,tuple) and len(p)==2 and isinstance(p[0],str) and BATCH.fullmatch(p[0]) and digest(p[1]),"approved intent seal")
            fixed[op]=p
        require(fixed["transition"][0]!=fixed["append"][0],"distinct intents")
        self.readback=readback;self.lease=lease;self._plans=fixed
        self._scope_check=scope_check
        self._attempted=set()
        self._transition_verified=None;self._transition_intent=None
    def _once(self,k,url,payload):
        require(k not in self._attempted,"already attempted; reconcile without retry")
        self._attempted.add(k)
        # Readback transport rejects redirects, invalid JSON and 202. That
        # exception is deliberately treated as an ambiguous mutation outcome
        # by the journey, which must independently inspect/lookup, not resend.
        return self.readback._post(url,payload)
    def control(self,operation,before):
        require(operation in ("enable-sync","pause"),"restricted control")
        v=self.readback.inspect()
        require(isinstance(v,dict) and set(v)=={"status","lifecycle","identityRevision","consentRevision","epoch","enabled","uploadAuthorized","releaseAdmission"} and
          v["status"]=="account-state" and v["lifecycle"]==before.lifecycle=="active" and type(v["enabled"]) is bool and v["enabled"] is before.enabled and
          v["uploadAuthorized"] is False and v["releaseAdmission"] is False and
          all(integer(v[k]) for k in ("identityRevision","consentRevision","epoch")) and
          (v["identityRevision"],v["consentRevision"],v["epoch"])==(before.identity_revision,before.revision,before.epoch),"consent drift")
        require(self._scope_check(self.lease,"consent-"+operation) is True,"control scope unconfirmed")
        if operation=="enable-sync":require(not before.enabled and self.lease.issue_allowed(self.readback.now()),"consent window")
        return self._once("control:"+operation,CONTROL,{"p_account":self.lease.account,"p_operation":operation,"p_identity_revision":before.identity_revision,"p_consent_revision":before.revision,"p_epoch":before.epoch,"p_explicit":True})
    def write(self,request):
        require(isinstance(request,dict) and set(request)=={"operation","batchId","baseRevision","baseDigest","commands","explicit"} and request["explicit"] is True,"explicit write")
        p=copy.deepcopy(request);op=p["operation"]
        require(isinstance(op,str) and op in self._plans,"restricted workout operation")
        batch,seal=self._plans[op]
        require(p["batchId"]==batch and command_seal(p["commands"])==seal,"fictional intent seal mismatch")
        require(integer(p["baseRevision"]) and digest(p["baseDigest"]),"head shape")
        require(self.lease.issue_allowed(self.readback.now()) and self._scope_check(self.lease,"write-"+op) is True,"write window or scope")
        base=self.readback.head()
        require(base.generation==self.lease.baseline.generation and (base.revision,base.digest)==(p["baseRevision"],p["baseDigest"]),"stale head")
        if op=="transition":require(base==self.lease.baseline,"transition baseline")
        else:require(self._transition_verified==base,"append requires independently verified transition")
        if op=="transition":self._transition_intent={k:copy.deepcopy(p[k]) for k in ("batchId","baseRevision","baseDigest","commands")}
        return self._once("write:"+op,EDGE,p)
    def confirm_transition(self,head):
        # Read-only lookup against the immutable approved transition intent
        # must verify exactly this head. No success based on HTTP write alone.
        require(isinstance(head,Head) and "write:transition" in self._attempted,"transition attempt required")
        require(head.generation==self.lease.baseline.generation and head.revision>self.lease.baseline.revision and self.readback.head()==head,"transition head")
        intent=self._transition_intent
        require(intent is not None,"transition intent missing")
        receipt=self.readback.lookup({"operation":"transition-intent","intent":copy.deepcopy(intent)})
        require(classify_outcome("transition",intent["batchId"],self.lease.baseline,head,receipt,len(intent["commands"]))=="COMMITTED_VERIFIED","transition receipt unconfirmed")
        self._transition_verified=head
