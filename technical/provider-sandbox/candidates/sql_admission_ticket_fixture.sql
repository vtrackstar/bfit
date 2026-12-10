-- Rollback-only fixture parity. Not a migration, signer, credential store,
-- exposed RPC or writer. Caller must independently reconstruct locked context.
CREATE FUNCTION bfit_admission_fixture.verify_ticket(p_key bytea,p_ticket jsonb,p_observed jsonb,p_now bigint) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE e jsonb; tag text; f text; n bigint; raw text; expected bytea; supplied bytea; diff integer:=0;
 fields constant text[]:=ARRAY['subject','session','account','intent','expectedRevision','baseDigest','candidateDigest','scope','identityRevision','consentRevision','epoch','validatorSeal','issuedAt','expiresAt'];
BEGIN
 IF p_key IS NULL OR octet_length(p_key)<>32 OR p_now IS NULL OR p_now<0 OR p_now>9007199254740991
 OR jsonb_typeof(p_ticket) IS DISTINCT FROM 'object' OR octet_length(p_ticket::text)>16384
 OR jsonb_typeof(p_observed) IS DISTINCT FROM 'object' OR octet_length(p_observed::text)>16384 THEN RETURN false; END IF;
 IF (SELECT count(*) FROM jsonb_object_keys(p_ticket))<>2 OR NOT(p_ticket ?& ARRAY['envelope','tag']) THEN RETURN false; END IF;
 e:=p_ticket->'envelope';tag:=p_ticket->>'tag';
 IF jsonb_typeof(e) IS DISTINCT FROM 'object' OR jsonb_typeof(p_ticket->'tag') IS DISTINCT FROM 'string' OR tag !~ '^[0-9a-f]{64}$' OR e IS DISTINCT FROM p_observed THEN RETURN false; END IF;
 IF (SELECT count(*) FROM jsonb_object_keys(e))<>14 OR NOT(e ?& fields) THEN RETURN false; END IF;
 FOREACH f IN ARRAY ARRAY['subject','session','account','intent'] LOOP
  IF jsonb_typeof(e->f) IS DISTINCT FROM 'string' OR NOT((e->>f) ~ '^fixture-[A-Za-z0-9_-]{1,120}$' OR (e->>f)=ANY(ARRAY['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','44444444-4444-4444-8444-444444444444','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'])) THEN RETURN false; END IF;
 END LOOP;
 FOREACH f IN ARRAY ARRAY['baseDigest','candidateDigest','validatorSeal'] LOOP
  IF jsonb_typeof(e->f) IS DISTINCT FROM 'string' OR e->>f !~ '^[0-9a-f]{64}$' THEN RETURN false; END IF;
 END LOOP;
 IF jsonb_typeof(e->'scope') IS DISTINCT FROM 'string' OR NOT((e->>'scope')=ANY(ARRAY['restored-conditioning-outside-append-v1','restored-50plus-review-append-v1','restored-glutes-review-append-v1','restored-weekend-completed-append-v1','restored-mobility-stable-practice-v1','restored-pushup-session-v1','restored-pullup-session-v1','restored-pistol-journal-v1','restored-5k-finalized-session-v1'])) THEN RETURN false; END IF;
 FOREACH f IN ARRAY ARRAY['expectedRevision','identityRevision','consentRevision','epoch','issuedAt','expiresAt'] LOOP
  IF jsonb_typeof(e->f) IS DISTINCT FROM 'number' OR e->>f !~ '^(0|[1-9][0-9]{0,15})$' OR p_observed->>f IS DISTINCT FROM e->>f THEN RETURN false; END IF;
  n:=(e->>f)::bigint;
  IF n>9007199254740991 OR (f=ANY(ARRAY['expectedRevision','identityRevision','epoch']) AND n<1) THEN RETURN false; END IF;
 END LOOP;
 IF (e->>'expiresAt')::bigint-(e->>'issuedAt')::bigint NOT BETWEEN 1 AND 120000 OR p_now<(e->>'issuedAt')::bigint OR p_now>=(e->>'expiresAt')::bigint THEN RETURN false; END IF;
 -- Exact fixture domain + NUL byte, sorted compact ASCII scalar JSON.
 SELECT '{'||string_agg(to_json(key)::text||':'||value::text,',' ORDER BY key COLLATE "C")||'}' INTO raw FROM jsonb_each(e);
 expected:=extensions.hmac(convert_to('bfit-fixture-hosted-increment-admission-v1','UTF8')||decode('00','hex')||convert_to(raw,'UTF8'),p_key,'sha256');
 supplied:=decode(tag,'hex');
 -- Compare all 32 bytes; do not claim SQL timing-side-channel resistance.
 FOR i IN 0..31 LOOP diff:=diff | (get_byte(expected,i) # get_byte(supplied,i)); END LOOP;
 RETURN diff=0;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN false;
END;
$$;
REVOKE ALL ON FUNCTION bfit_admission_fixture.verify_ticket(bytea,jsonb,jsonb,bigint) FROM PUBLIC;
