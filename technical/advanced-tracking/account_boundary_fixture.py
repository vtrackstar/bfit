"""Staged owner-only account boundary. No live connection, route or writes."""
import re
import hmac

def ident(v):
    return isinstance(v,str) and re.fullmatch(r'fixture-[a-z0-9-]{1,62}',v) is not None

def authorize_fixture(db, sessions, token, *, operation, csrf, resolve_consent, sync_guard, clock):
    """Internal adapter; db must already be in caller-owned transaction.
    Sessions is the existing DurableFixtureSessions-compatible authority.
    Consent resolver and sync guard are trusted server dependencies.
    Return scope only; no training authorization or database mutation.
    """
    if operation not in ('read','append') or not callable(resolve_consent) or not callable(sync_guard):
        raise PermissionError('unsupported request')
    if not isinstance(token,str) or re.fullmatch(r'[a-f0-9]{64}',token) is None:
        raise PermissionError('session unavailable')
    principal=sessions.resolve(token)
    if not isinstance(principal,dict) or principal.get('role')!='client' or principal.get('revoked') is not False:
        raise PermissionError('owner session required')
    tenant,subject=principal.get('tenant'),principal.get('actor')
    if not ident(tenant) or not ident(subject):
        raise PermissionError('fixture identity required')
    now=clock()
    verified,expires=principal.get('verifiedAt'),principal.get('expires')
    if any(type(v) is not int for v in (now,verified,expires)) or not 0<=now-verified<=300000 or now>=expires:
        raise PermissionError('fresh session required')
    if operation=='append':
        expected=principal.get('csrf')
        if not isinstance(csrf,str) or not isinstance(expected,str) or not re.fullmatch(r'[a-f0-9]{64}',csrf) or not hmac.compare_digest(csrf,expected):
            raise PermissionError('csrf required')
    # Same existing domain-before-session lock order as training_sync_control.py.
    db.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,58241009))",(tenant,))
    guard=sessions.transaction_guard(token,principal)
    guard(db)
    # Must reject deletion fence and paused sync; no implicit consent from account existence.
    sync_guard(db,tenant,subject)
    consent=resolve_consent(db,tenant,subject)
    if not isinstance(consent,dict) or set(consent)!={'tenant','subject','scope','active','revision'} or consent['tenant']!=tenant or consent['subject']!=subject or consent['scope']!='advanced-self-sync' or consent['active'] is not True or type(consent['revision']) is not int or consent['revision']<1:
        raise PermissionError('explicit advanced consent required')
    guard(db)
    return dict(tenant=tenant,subject=subject,consentRevision=consent['revision'],operation=operation,trainingAuthorized=False,productionEnabled=False)
