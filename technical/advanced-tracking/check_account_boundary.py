from account_boundary_fixture import authorize_fixture
def run():
    n=0
    def ok(x):
        nonlocal n
        assert x,n
        n+=1
    class DB:
        def __init__(self):self.events=[]
        def execute(self,sql,params):self.events.append(('lock',params))
    class Sessions:
        def __init__(self):
            self.p=dict(tenant='fixture-team',actor='fixture-a',role='client',revoked=False,verifiedAt=100,expires=10000,csrf='b'*64)
            self.revoked=False
        def resolve(self,token):return self.p.copy()
        def transaction_guard(self,token,expected):
            def check(db):
                db.events.append(('guard',))
                if self.revoked or expected!=self.p:raise PermissionError('changed session')
            return check
    s=Sessions();db=DB();consent=dict(tenant='fixture-team',subject='fixture-a',scope='advanced-self-sync',active=True,revision=1)
    def sync(db,t,u):db.events.append(('sync',t,u))
    def resolve(db,t,u):db.events.append(('consent',t,u));return consent.copy()
    def call(**kw):
        opts=dict(operation='append',csrf='b'*64,resolve_consent=resolve,sync_guard=sync,clock=lambda:200);opts.update(kw)
        return authorize_fixture(db,s,'a'*64,**opts)
    def rejects(**kw):
        try:call(**kw)
        except PermissionError:ok(True)
        else:ok(False)
    r=call();ok(r['subject']=='fixture-a' and r['consentRevision']==1 and not r['productionEnabled'])
    ok([e[0] for e in db.events]==['lock','guard','sync','consent','guard'])
    rejects(csrf='c'*64);rejects(operation='export');rejects(clock=lambda:10000)
    ok(call(operation='read',csrf=None)['operation']=='read')
    consent['active']=False;rejects();consent['active']=True
    consent['subject']='fixture-b';rejects();consent['subject']='fixture-a'
    s.p['role']='coach';rejects();s.p['role']='client'
    s.revoked=True;rejects();s.revoked=False
    def blocked(*_):raise PermissionError('paused or fenced')
    rejects(sync_guard=blocked)
    def revoke_during(*_):s.revoked=True;return consent.copy()
    rejects(resolve_consent=revoke_during)
    print(f'{n} account boundary fixture checks passed')
if __name__=='__main__':run()
