"""Server-side PKCE flow rehearsal, no provider network, no HTTP route or real account.
Production must use vetted provider SDK, durable single-use state and a private cookie.
"""
import base64,hashlib,hmac,re,secrets,threading
from .provider_enrollment_candidate import enrollment_proof

def digest(v):return hashlib.sha256(v.encode("ascii")).hexdigest()
def opaque(v):return isinstance(v,str) and re.fullmatch(r"[a-f0-9]{64}",v) is not None
def challenge(v):return base64.urlsafe_b64encode(hashlib.sha256(v.encode("ascii")).digest()).decode().rstrip("=")
def result(status):return dict(status=status,productionEnabled=False,uploadAuthorized=False,guestAvailable=True)

class CallbackFixture:
    def __init__(self,*,clock,config,exchange,verify,current_session,fictional=False,capacity=1000):
        if fictional is not True or not all(callable(x) for x in (clock,exchange,verify,current_session)) or type(capacity) is not int or not 1<=capacity<=1000:raise ValueError("Isolated fixture required")
        self.clock=clock;self.config=dict(config);self.exchange=exchange;self.verify=verify;self.current_session=current_session;self.capacity=capacity
        self.pending={};self.by_browser={};self.lock=threading.RLock()
    def _drop(self,k):
        old=self.pending.pop(k,None)
        if old:self.by_browser.pop(old["browser"],None)
    def _prune(self,now):
        for k,v in list(self.pending.items()):
            if now>=v["expires"] or now<v["created"]:self._drop(k)
    def start(self,browser,kind,*,explicit=False):
        # browser is server-generated cookie binding, not a user ID or client assertion.
        if not opaque(browser) or kind not in ("create","sign-in","recover") or explicit is not True:return None
        with self.lock:
            now=self.clock()
            if type(now) is not int or now<0:return None
            self._prune(now);b=digest(browser)
            if b in self.by_browser or len(self.pending)>=self.capacity:return None
            state=secrets.token_hex(32);v=secrets.token_hex(32);k=digest(state)
            self.pending[k]=dict(browser=b,kind=kind,verifier=v,created=now,expires=now+300,phase="pending")
            self.by_browser[b]=k
            return dict(state=state,challenge=challenge(v),method="S256",expires=now+300)
    def cancel(self,browser):
        if not opaque(browser):return False
        with self.lock:
            k=self.by_browser.get(digest(browser))
            if not k:return False
            self._drop(k);return True
    def complete(self,browser,state,code):
        if not opaque(browser) or not opaque(state) or not isinstance(code,str) or not re.fullmatch(r"[A-Za-z0-9_-]{16,512}",code):return result("unavailable")
        k=digest(state)
        with self.lock:
            now=self.clock()
            if type(now) is not int or now<0:return result("unavailable")
            self._prune(now);p=self.pending.get(k)
            if not p or not hmac.compare_digest(p["browser"],digest(browser)) or p["phase"]!="pending":return result("unavailable")
            p["phase"]="exchanging"
        # Network/verification would run outside the lock. Never retry an uncertain code exchange.
        try:
            token=self.exchange(code,p["verifier"])
            # Never return token or identity to the browser. Verify current permanent session.
            subject=enrollment_proof(token,self.config,self.verify,self.current_session,self.clock(),explicit=True,fictional=True)
        except Exception:subject=None
        with self.lock:
            current=self.pending.get(k);now=self.clock()
            if current is not p:return result("unavailable")
            self._drop(k)
            if type(now) is not int or not p["created"]<=now<p["expires"] or not subject:return result("unavailable")
            # Recovery is not login or enrollment. A real password update is still required.
            return result("recovery-review-required" if p["kind"]=="recover" else "identity-review-ready")
