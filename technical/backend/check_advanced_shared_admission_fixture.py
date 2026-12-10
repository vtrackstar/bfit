"""Synthetic boundary checks, no hosted credentials."""
from copy import deepcopy
from .advanced_shared_admission_fixture import review,PIN,HOLD
from .nine_family_server_preflight import raw_digest,rows
scope=dict(subject="fixture-owner",tenant="fixture-team",epoch=1)
history=[dict(id="fixture-start",epoch=1,expectedVersion=0,type="start")]
command=dict(id="fixture-result",epoch=1,expectedVersion=1,type="record")
candidate=dict(version=2,scope=scope)
native=[["bfit-first-pushup-v1",'{"completed":false}']]
b=dict(build=PIN,**scope,baseVersion=1,commandId=command["id"],historyDigest=raw_digest(history),commandDigest=raw_digest(command),candidateDigest=raw_digest(candidate),nativeDigest=raw_digest(rows(native)))
args=dict(trusted_scope=dict(**scope,verified=True,sessionActive=True),trusted_control=dict(**scope,consentEnabled=True,safetyClear=True,version=1),trusted_replay=dict(binding=b,scope=scope,version=2,semanticValid=True,historyPreserved=True),native_before=native,native_after=native,history=history,command=command,candidate=candidate,fictional=True)
assert review(b,**args)==dict(status="fixture-integration-reviewed",writeAuthorized=False,releaseAdmission=False)
count=0
for key,value in [("fictional",False),("trusted_scope",{**args["trusted_scope"],"sessionActive":False}),("trusted_control",{**args["trusted_control"],"consentEnabled":False}),("trusted_control",{**args["trusted_control"],"safetyClear":False}),("trusted_control",{**args["trusted_control"],"version":0}),("trusted_replay",{**args["trusted_replay"],"semanticValid":False}),("trusted_replay",{**args["trusted_replay"],"historyPreserved":False}),("trusted_replay",{**args["trusted_replay"],"version":3}),("native_after",[]),("native_after",[["bfit-advanced-v1","{}"]]),("native_after",[["bfit-first-pushup-v1",'{"completed":true}']]),("history",[]),("command",{**command,"expectedVersion":0}),("candidate",{})]:
    assert review(b,**{**args,key:value})==HOLD,key
    count+=1
for key,value in [("build","unreviewed"),("epoch",2),("subject","fixture-other"),("baseVersion",1000),("commandId","fixture-other"),("historyDigest","0"*64),("nativeDigest","0"*64)]:
    assert review({**b,key:value},**args)==HOLD,key
    count+=1
# Rebind digests and mock review to prove duplicate IDs are independently rejected.
dup={**command,"id":history[0]["id"]}
bad={**b,"commandId":dup["id"],"commandDigest":raw_digest(dup)}
assert review(bad,**{**args,"command":dup,"trusted_replay":{**args["trusted_replay"],"binding":bad}})==HOLD
count+=1
print(f"Advanced shared admission fixture: 1 review-only acceptance, {count} denials")
