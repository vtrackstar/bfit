"""Default-disabled, private customer service composition.

The trusted hosting adapter supplies an opaque session resolver, a durable
one-use confirmation consumer, sealed native review, and fresh dedicated
connections for each lane. No public HTTP handler, cookies, provider exchange,
credentials, storage provisioning, or deployment are implemented here.
Never bind these dependencies to values or callbacks from a request.
"""
import time
from .customer_control_executor import CLAIMS,ISSUER,HOLD,need,uid,uint,shape,validate as validate_control,result_ok,execute_customer_control
from .customer_receipt_executor import validate as validate_receipt,execute_customer_receipt
from .customer_history_executor import execute_customer_history
from .customer_native_write_executor import create_customer_native_writer
from .customer_initial_link_review import prepare_initial_link,CONSENT,raw
from .customer_increment_review import prepare_increment
from .customer_native_replay_review import strict,sha,digest

MAX_BODY=8500000
CONTROL=("enable-sync","pause","resume","request-deletion")

def create_customer_service(*,enabled=False,resolve_session=None,consume_confirmation=None,
                            connect_lane=None,review_native=None,review_transition=None,clock=time.time):
    if enabled is not True:
        return lambda *_:dict(HOLD)
    need(all(callable(x) for x in (resolve_session,consume_confirmation,connect_lane,review_native,review_transition,clock)))

    def lane(name,fn):
        # No shared pool or caller connection. Always close even after HOLD,
        # exception, or ambiguous commit; never automatically repeat a write.
        db=connect_lane(name)
        try:return fn(db)
        finally:db.close()

    def resolve(ref):
        state=resolve_session(ref)
        need(shape(state,("account","claims")))
        c=state["claims"]
        need(shape(c,CLAIMS) and uid(c["sub"]) and uid(c["session_id"]))
        need(c["iss"]==ISSUER and c["aud"]==c["role"]=="authenticated" and c["is_anonymous"] is False)
        now=clock()
        need(uint(c["iat"]) and uint(c["exp"]) and c["iat"]<=now<c["exp"] and now-c["iat"]<=300 and 0<c["exp"]-c["iat"]<=3600)
        account=state["account"]
        need(account is None or (uid(account) and account!=c["sub"]))
        return {"account":account,"claims":dict(c)}

    def dispatch(session_ref,request_json):
        try:
            # Ref is issued by the session adapter, not a bearer or UUID.
            need(digest(session_ref) and isinstance(request_json,str))
            need(len(request_json.encode("utf-8"))<=MAX_BODY)
            request=strict(request_json)
            need(isinstance(request,dict))
            op=request.get("operation")
            state=resolve(session_ref);c=state["claims"];account=state["account"]
            def same_session():
                need(resolve(session_ref)==state)
            def confirm():
                # The consumer must atomically verify and consume an existing
                # user confirmation for these exact canonical request bytes.
                # It receives only metadata/digest, never the workout content.
                ticket=request["confirmation"]
                need(digest(ticket))
                payload={k:v for k,v in request.items() if k!="confirmation"}
                binding={"sessionRef":session_ref,"subject":c["sub"],"session":c["session_id"],"account":account,"operation":op,"requestDigest":sha(raw(payload))}
                need(consume_confirmation(ticket,binding) is True)
                same_session()
            def control(args,name="control",mutating=False):
                cmd={"name":name,"args":args,"claims":c}
                statement,params,_=validate_control(cmd)
                if mutating:confirm()
                same_session()
                result=lane("control",lambda db:execute_customer_control(db,cmd))
                need(result_ok(result,statement,params))
                # Enrollment is not session binding: hosting must attach the
                # returned own account through its separate qualified flow.
                if name=="enroll" and result!=HOLD:
                    need(result["accountId"]!=c["sub"])
                return result
            if op=="enroll":
                need(account is None and shape(request,("operation","explicit","confirmation")) and request["explicit"] is True)
                return control([True],"enroll",True)
            need(account is not None and request.get("account")==account)
            if op=="inspect":
                need(shape(request,("operation","account")))
                return control([account,"inspect",None,None,None,False])
            if op in CONTROL:
                need(shape(request,("operation","account","identityRevision","consentRevision","epoch","explicit","confirmation")))
                return control([account,op,request["identityRevision"],request["consentRevision"],request["epoch"],request["explicit"]],mutating=True)
            if op in ("initial-receipt","increment-receipt"):
                initial=op=="initial-receipt"
                keys=("operation","account","request","nextDigest") if initial else ("operation","account","request","baseRevision","baseDigest","nextDigest","sourceDigest")
                need(shape(request,keys))
                args=[account,request["request"],request["nextDigest"]] if initial else [account,request["request"],request["baseRevision"],request["baseDigest"],request["nextDigest"],request["sourceDigest"]]
                cmd={"name":op,"claims":c,"args":args}
                _,_,_,revision,expected=validate_receipt(cmd)
                same_session()
                result=lane("receipt",lambda db:execute_customer_receipt(db,cmd))
                need(result==HOLD or (shape(result,("status","revision","digest","releaseAdmission")) and result["status"]=="receipt-verified" and type(result["revision"]) is int and result["revision"]==revision and result["digest"]==expected and result["releaseAdmission"] is False))
                return result
            need(op in ("initial-link","increment","add-family"))
            fields=("operation","account","request","identityRevision","consentRevision","epoch","sourceRevision","sourceDigest","nextDigest","explicit","source","confirmation")
            need(shape(request,fields if op=="initial-link" else (*fields,"baseRevision","baseDigest")))
            need(request["explicit"] is True and isinstance(request["source"],str))
            # The exact confirmation includes every source byte and metadata.
            conf={k:request[k] for k in CONSENT if k not in ("subject","session")}
            conf.update(subject=c["sub"],session=c["session_id"])
            # Validate and review before spending the confirmation; then bind
            # it atomically and recheck session. SQL rechecks current head and
            # consent after review and before writing.
            if op=="initial-link":
                cmd,check=prepare_initial_link(claims=c,consent=conf,source_json=request["source"],review_native=review_native,clock=clock)
            else:
                conf.update(operation=op,baseRevision=request["baseRevision"],baseDigest=request["baseDigest"])
                cmd,check=prepare_increment(claims=c,consent=conf,source_json=request["source"],read_history=lambda q:lane("history",lambda db:execute_customer_history(db,q)),review_native=review_native,review_transition=review_transition,clock=clock)
            confirm()
            writer=create_customer_native_writer(enabled=True,review_exact=check)
            result=lane("writer",lambda db:writer(db,cmd))
            expected=1 if op=="initial-link" else request["baseRevision"]+1
            need(result==HOLD or (shape(result,("status","revision","digest","releaseAdmission")) and result["status"] in ("committed","replay-noop") and type(result["revision"]) is int and result["revision"]==expected and result["digest"]==request["nextDigest"] and result["releaseAdmission"] is False))
            return result
        except Exception:
            return dict(HOLD)
    return dispatch
