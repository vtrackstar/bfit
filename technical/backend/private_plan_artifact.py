"""Private fixture artifact boundary; no real plan bytes or production download rights."""
import hashlib,hmac,json
from .private_http import exact,token,strict_object
from .private_plan_access import plan_metadata,ident
from .contracts import Hold

MAX_ARTIFACT=8192

def artifact_bytes(reference,snapshot_hash):
    # Only a non-executable, explicitly fictional evidence document is admitted.
    return json.dumps(dict(environment="synthetic",kind="delivery-proof",reference=reference,snapshotHash=snapshot_hash,trainingAuthorized=False,releaseAdmission=False),sort_keys=True,separators=(",",":"),ensure_ascii=True).encode("ascii")

def artifact_binding(identity,order,evidence):
    metadata=plan_metadata(identity,order,evidence)
    try:
        approval,delivery=evidence["approval"],evidence["delivery"]
        checksum=approval["artifactHash"];size=approval["artifactBytes"]
        if not token(checksum) or type(size) is not int or not 0<size<=MAX_ARTIFACT:raise ValueError("artifact")
        if delivery["artifactHash"]!=checksum or type(delivery["artifactBytes"]) is not int or delivery["artifactBytes"]!=size:raise ValueError("delivery binding")
        if not ident(delivery["record"]):raise ValueError("record")
        # Pin all decision-relevant fields, not arbitrary source data or unrelated PII.
        fields={
            "catalog":("service","kind","verified","fresh","admitted","mappingRevision"),
            "order":("tenant","owner","order","service","terms","quote","case","intakeVersion","accepted","status","total","currency","acceptedDay"),
            "payment":("tenant","owner","order","provider","verified","fresh","reference","status","uniqueOrder","quote","amount","currency","refund","dispute","paidDay"),
            "intake":("tenant","owner","order","case","version","accepted","safety","acceptedDay"),
            "approval":("tenant","owner","order","case","intakeVersion","service","terms","humanApproved","verified","approvalId","reference","snapshotHash","approvedDay","artifactHash","artifactBytes"),
            "delivery":("tenant","owner","order","verified","fresh","recipient","restricted","publicOrigin","privateCache","isolatedCopy","readback","right","record","reference","snapshotHash","approvalId","deliveredDay","artifactHash","artifactBytes")
        }
        projected={k:{name:evidence[k][name] for name in names} for k,names in fields.items()}
        evidence_digest=hashlib.sha256(json.dumps(projected,sort_keys=True,separators=(",",":"),allow_nan=False).encode()).hexdigest()
        return dict(tenant=identity["tenant"],owner=identity["actor"],order=order,record=delivery["record"],reference=metadata["reference"],approval=metadata["approval"],snapshotHash=metadata["snapshotHash"],artifactHash=checksum,artifactBytes=size,terms=metadata["terms"],mappingRevision=metadata["mappingRevision"],payment=evidence["payment"]["reference"],evidenceDigest=evidence_digest)
    except (KeyError,TypeError,ValueError,AttributeError):raise Hold("private_artifact_review")

def validate_artifact(binding,artifact):
    try:
        keys=("tenant","owner","order","record","reference","bytes")
        if not exact(artifact,keys) or any(artifact[k]!=binding[k] for k in keys[:-1]):raise ValueError("scope")
        data=artifact["bytes"]
        if type(data) is not bytes or len(data)!=binding["artifactBytes"] or len(data)>MAX_ARTIFACT:raise ValueError("length")
        if not hmac.compare_digest(hashlib.sha256(data).hexdigest(),binding["artifactHash"]):raise ValueError("digest")
        # Verify raw bytes, not merely a filename, arbitrary JSON, or claimed approval flag.
        if data!=artifact_bytes(binding["reference"],binding["snapshotHash"]):raise ValueError("payload")
        return data
    except (KeyError,TypeError,ValueError,AttributeError):raise Hold("private_artifact_review")
