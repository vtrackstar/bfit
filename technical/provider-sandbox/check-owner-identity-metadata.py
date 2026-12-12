"""Owner-attended read-only identity reconciliation. Python 3 standard library only.
Never prints tokens, identity values, digests, or provider response bodies.
Uses existing Supabase management access; does not change any settings.
"""
import argparse
import getpass
import hmac
import json
import os
import re
import sys
import urllib.request
import urllib.error

BASE = "https://api.supabase.com/v1/projects/plymigufepnnlzgybpuh"
NAMES = ("BFIT_OWNER_PILOT_SUBJECT", "BFIT_OWNER_PILOT_EMAIL")
QUERY = """
WITH eligible AS (
 SELECT u.id, u.email FROM auth.users u
 WHERE u.role='authenticated' AND u.email_confirmed_at IS NOT NULL
 AND u.deleted_at IS NULL AND u.is_anonymous IS FALSE
 AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp())
 AND u.email IS DISTINCT FROM 'bfit-qa-test@example.com'
 AND NOT EXISTS (SELECT 1 FROM bfit_account.qa_native_subject q WHERE q.subject=u.id)
)
SELECT
 (SELECT count(*) FROM eligible) AS eligible_count,
 (SELECT count(*)=1 FROM bfit_account.customer_release_gate
  WHERE singleton AND enabled IS FALSE AND owner_pilot_enabled IS FALSE
  AND owner_pilot_subject IS NULL) AS gates_safe,
 (SELECT pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(id::text,'UTF8')),'hex')
  FROM eligible LIMIT 1) AS subject_digest,
 (SELECT pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(email,'UTF8')),'hex')
  FROM eligible LIMIT 1) AS email_digest
"""
HEX = re.compile(r"[0-9a-fA-F]{64}")

class Blocked(Exception):
    pass

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise Blocked("Unexpected redirect; stopped.")

def request(token, path, payload=None):
    data = None if payload is None else json.dumps(payload).encode()
    req = urllib.request.Request(BASE+path, data=data, headers={
        "Authorization":"Bearer "+token, "Accept":"application/json",
        "Content-Type":"application/json"}, method="GET" if data is None else "POST")
    try:
        with urllib.request.build_opener(NoRedirect()).open(req, timeout=25) as r:
            raw = r.read(1_000_001)
            if len(raw)>1_000_000:
                raise Blocked("Response too large.")
            return json.loads(raw)
    except urllib.error.HTTPError as e:
        raise Blocked("Provider request rejected (HTTP %d); check existing token read permissions." % e.code) from None
    except (urllib.error.URLError, TimeoutError, ValueError):
        raise Blocked("Provider request unavailable or malformed.") from None

def verify(metadata, rows):
    if not isinstance(metadata,list) or not isinstance(rows,list) or len(rows)!=1 or not isinstance(rows[0],dict):
        raise Blocked("Unexpected response shape.")
    row=rows[0]
    if type(row.get("eligible_count")) is not int or row["eligible_count"]!=1 or row.get("gates_safe") is not True:
        raise Blocked("Eligible identity or disabled gate state changed.")
    for name, field in zip(NAMES, ("subject_digest","email_digest")):
        items=[x.get("value") for x in metadata if isinstance(x,dict) and x.get("name")==name]
        expected=row.get(field)
        if len(items)!=1 or not isinstance(items[0],str) or not isinstance(expected,str) or not HEX.fullmatch(items[0]) or not HEX.fullmatch(expected):
            raise Blocked("Required fingerprint absent or not SHA-256 shaped.")
        if not hmac.compare_digest(items[0].lower(),expected.lower()):
            raise Blocked("Configured owner fingerprint does not match exactly.")
    return True

def self_test():
    a,b="a"*64,"b"*64
    meta=[{"name":NAMES[0],"value":a},{"name":NAMES[1],"value":b}]
    row={"eligible_count":1,"gates_safe":True,"subject_digest":a,"email_digest":b}
    assert verify(meta,[row])
    for m,r in [(meta[:1],[row]),(meta+meta[:1],[row]),(meta,[dict(row,eligible_count=2)]),
                (meta,[dict(row,gates_safe=False)]),(meta,[dict(row,email_digest=a)]),
                ([dict(meta[0],value="plaintext"),meta[1]],[row]),(meta,[])]:
        try:
            verify(m,r)
        except Blocked:
            continue
        raise AssertionError("Rejected fixture accepted")
    print("BFIT_OWNER_METADATA_FIXTURE_PASS")

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--self-test",action="store_true")
    args=parser.parse_args()
    if args.self_test:
        self_test()
        return 0
    token=os.environ.get("SUPABASE_ACCESS_TOKEN") or getpass.getpass("Existing Supabase management access token (hidden): ")
    if not token or any(c.isspace() for c in token):
        print("HOLD: management token missing or invalid format.")
        return 1
    try:
        metadata=request(token,"/secrets")
        rows=request(token,"/database/query/read-only",{"query":QUERY})
        verify(metadata,rows)
        print("BFIT_OWNER_IDENTITY_METADATA_PASS; both admissions disabled; no settings changed.")
        return 0
    except Blocked as e:
        print("HOLD: "+str(e))
        return 1
    except Exception:
        print("HOLD: unexpected error; no provider payload printed.")
        return 1

if __name__=="__main__":
    sys.exit(main())
