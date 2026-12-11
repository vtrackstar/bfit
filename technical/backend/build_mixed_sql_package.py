"""Deterministic local migration candidate, not hosted authorization.
Inputs pinned by Git blob IDs. Only new mixed objects; no data migration,
key insertion, account opt-in, or persistent grant on existing schemas.
"""
import hashlib,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]/"provider-sandbox/candidates"
PINS={
  "mixed_activation_gate_fixture.sql": "69f890b21c51e2a932d649b32b6d06085b823c92",
  "portable_mixed_append_fixture.sql": "69e8417febb97d686bc5b2f3e551976e72401f28",
  "mixed_inventory_reader_fixture.sql": "9cff2eb60a563fb845c47f1f62e9cadf2a6e30ea",
  "mixed_history_export_fixture.sql": "b013673485c9f500d87d53e8d506bd8abf429f0e",
  "mixed_restore_review_fixture.sql": "e64c505896fb6e5bd63553cf654e6a85e36c3e3c"
}
SIGS={
"fixture_mixed_inventory":"uuid,bigint,bigint,bigint",
"fixture_mixed_export":"uuid,bigint,bigint,bigint,boolean",
"fixture_mixed_restore":"uuid,text,bigint,bigint,bigint,bigint,text,uuid,text,text,boolean",
"fixture_portable_append":"text,text,text",
}
def source(name):
    b=(ROOT/name).read_bytes()
    assert hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()==PINS[name],"reviewed SQL pin changed"
    return b.decode("utf-8")
def package():
    # Existing admitted_session_subject verifies the provider JWT, locks the
    # current session and validates the subject. As in existing restore RPC,
    # read the session identifier from that already-verified claim context.
    # No new auth schema USAGE or explicit grants to auth.jwt().
    pieces=[source("mixed_activation_gate_fixture.sql")]
    for name in ("portable_mixed_append_fixture.sql","mixed_inventory_reader_fixture.sql","mixed_history_export_fixture.sql","mixed_restore_review_fixture.sql"):
        text=source(name)
        role="bfit_training_writer" if name.startswith("portable") else "bfit_training_reader"
        for line in (
            "GRANT USAGE ON SCHEMA auth TO "+role+";",
            "GRANT EXECUTE ON FUNCTION auth.jwt() TO "+role+";",
            "GRANT EXECUTE ON FUNCTION bfit_account.admitted_session_subject() TO "+role+";",
        ):text=text.replace(line+"\n","")
        text=text.replace("auth.jwt()","current_setting('request.jwt.claims',true)::jsonb")
        aid="aid" if role=="bfit_training_writer" else "p_account"
        mode="write" if role=="bfit_training_writer" or name.startswith("mixed_restore") else "read"
        anchor=" PERFORM pg_advisory_xact_lock(hashtextextended("+aid+"::text,58241029));"
        assert text.count(anchor)==1
        text=text.replace(anchor,anchor+"\n IF NOT bfit_mixed_gate_fixture.allowed("+aid+",sub,'"+mode+"') THEN RETURN hold;END IF;")
        # Keep the existing session and recovery helpers as prerequisites;
        # do not broaden their grants or touch old native endpoints.
        pieces.append(text)
    forward="\n".join(pieces)
    reverse=["DO $$ BEGIN IF EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE body->>'format'='mixed-history-v1') THEN RAISE EXCEPTION 'retain mixed privacy paths';END IF;END; $$;"]
    for name,sig in SIGS.items():
        reverse.extend(["DROP FUNCTION public.bfit_"+name+"("+sig+");","DROP FUNCTION bfit_account."+name+"("+sig+");"])
    reverse.extend([
        "DROP FUNCTION bfit_mixed_key_fixture.verify_append(text,text);",
        "DROP TABLE bfit_mixed_key_fixture.keyring;",
        "DROP SCHEMA bfit_mixed_key_fixture;",
        "REVOKE USAGE ON SCHEMA extensions FROM bfit_fixture_mixed_key_owner;",
        "REVOKE EXECUTE ON FUNCTION extensions.hmac(bytea,bytea,text) FROM bfit_fixture_mixed_key_owner;",
        "DROP ROLE bfit_fixture_mixed_key_owner;",
        "DROP FUNCTION bfit_mixed_gate_fixture.allowed(uuid,uuid,text);",
        "DROP TABLE bfit_mixed_gate_fixture.admission;",
        "DROP SCHEMA bfit_mixed_gate_fixture;",
        "DROP ROLE bfit_fixture_mixed_gate_owner;",
    ])
    reverse="\n".join(reverse)+"\n"
    return forward,reverse
def seal():
    f,r=package()
    return dict(format="mixed-sql-core-staging-v1",sources=PINS,forwardSha256=hashlib.sha256(f.encode()).hexdigest(),reverseSha256=hashlib.sha256(r.encode()).hexdigest(),enabled=False,deploy=False,releaseAdmission=False)
if __name__=="__main__":
    print(json.dumps(seal(),sort_keys=True))
