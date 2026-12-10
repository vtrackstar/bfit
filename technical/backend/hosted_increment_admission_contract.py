"""Fixture-only admission envelope contract. No signature, credential or write authority.
A trusted adapter must supply the independently observed context; this helper
does not authenticate an envelope and must not be exposed as an API.
"""
import re
FIELDS=("subject","session","account","intent","expectedRevision","baseDigest","candidateDigest","scope","identityRevision","consentRevision","epoch","validatorSeal","issuedAt","expiresAt")
SCOPES=frozenset(("restored-conditioning-outside-append-v1","restored-50plus-review-append-v1","restored-glutes-review-append-v1","restored-weekend-completed-append-v1","restored-mobility-stable-practice-v1","restored-pushup-session-v1","restored-pullup-session-v1","restored-pistol-journal-v1","restored-5k-finalized-session-v1"))
def matches(envelope,observed,now):
    if type(envelope) is not dict or type(observed) is not dict or set(envelope)!=set(FIELDS) or set(observed)!=set(FIELDS):return False
    if any(type(envelope[k]) is not type(observed[k]) or envelope[k]!=observed[k] for k in FIELDS):return False
    if any(type(envelope[k]) is not str or not 1<=len(envelope[k])<=128 for k in ("subject","session","account","intent")):return False
    if any(type(envelope[k]) is not str or not re.fullmatch("[0-9a-f]{64}",envelope[k]) for k in ("baseDigest","candidateDigest","validatorSeal")):return False
    if type(envelope["scope"]) is not str or envelope["scope"] not in SCOPES:return False
    if any(type(envelope[k]) is not int or not 0<=envelope[k]<=9007199254740991 for k in ("expectedRevision","identityRevision","consentRevision","epoch","issuedAt","expiresAt")):return False
    return type(now) is int and envelope["expectedRevision"]>=1 and envelope["identityRevision"]>=1 and envelope["epoch"]>=1 and 0<envelope["expiresAt"]-envelope["issuedAt"]<=120000 and envelope["issuedAt"]<=now<envelope["expiresAt"]
