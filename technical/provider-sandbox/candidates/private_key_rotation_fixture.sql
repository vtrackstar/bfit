-- Isolated synthetic key lifecycle rehearsal, not a migration or signer.
-- No live keys. Purpose-specific keys cannot be reused under another key ID.
CREATE ROLE bfit_fixture_key_owner NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE ROLE bfit_fixture_key_entry NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE SCHEMA bfit_key_rotation_fixture AUTHORIZATION bfit_fixture_key_owner;
REVOKE ALL ON SCHEMA bfit_key_rotation_fixture FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA bfit_key_rotation_fixture TO bfit_fixture_key_entry;
GRANT USAGE ON SCHEMA bfit_admission_fixture,extensions TO bfit_fixture_key_owner;
GRANT EXECUTE ON FUNCTION bfit_admission_fixture.verify_ticket(bytea,jsonb,jsonb,bigint),bfit_admission_fixture.verify_receipt_ticket(bytea,jsonb,jsonb,bigint) TO bfit_fixture_key_owner;
SET LOCAL ROLE bfit_fixture_key_owner;
CREATE TABLE bfit_key_rotation_fixture.keyring(
 kid text PRIMARY KEY CHECK(kid ~ '^fixture-[a-z0-9-]{1,48}$'),
 purpose text NOT NULL CHECK(purpose IN ('append','receipt')),
 material bytea NOT NULL UNIQUE CHECK(octet_length(material)=32),
 seal text NOT NULL CHECK(seal ~ '^[0-9a-f]{64}$'),
 issue_from bigint NOT NULL CHECK(issue_from>=0),
 issue_until bigint NOT NULL,
 verify_until bigint NOT NULL,
 revoked boolean NOT NULL DEFAULT false,
 CHECK(issue_from<issue_until AND issue_until<=verify_until),
 CHECK(verify_until<=9007199254740991)
);
-- Verification-only. Fixed domain and selected key; request cannot supply key
-- material or change key state. Clock injection is synthetic only.
CREATE FUNCTION bfit_key_rotation_fixture.check_key(p_purpose text,p_wrapped jsonb,p_observed jsonb,p_now bigint) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE k bfit_key_rotation_fixture.keyring%ROWTYPE; t jsonb; e jsonb; issued bigint; expires bigint;
BEGIN
 IF p_purpose IS NULL OR p_purpose NOT IN ('append','receipt') OR p_now IS NULL OR p_now<0 OR p_now>9007199254740991 OR jsonb_typeof(p_wrapped) IS DISTINCT FROM 'object' OR octet_length(p_wrapped::text)>16384 THEN RETURN false; END IF;
 IF (SELECT count(*) FROM jsonb_object_keys(p_wrapped))<>2 OR NOT(p_wrapped ?& ARRAY['kid','ticket']) OR jsonb_typeof(p_wrapped->'kid') IS DISTINCT FROM 'string' OR p_wrapped->>'kid' !~ '^fixture-[a-z0-9-]{1,48}$' THEN RETURN false; END IF;
 SELECT * INTO k FROM bfit_key_rotation_fixture.keyring WHERE kid=p_wrapped->>'kid' AND purpose=p_purpose FOR SHARE;
 IF NOT FOUND OR k.revoked OR p_now<k.issue_from OR p_now>=k.verify_until THEN RETURN false; END IF;
 t:=p_wrapped->'ticket';e:=t->'envelope';
 IF p_purpose='append' THEN
  IF NOT bfit_admission_fixture.verify_ticket(k.material,t,p_observed,p_now) THEN RETURN false; END IF;
 ELSE
  IF NOT bfit_admission_fixture.verify_receipt_ticket(k.material,t,p_observed,p_now) THEN RETURN false; END IF;
 END IF;
 issued:=(e->>'issuedAt')::bigint;expires:=(e->>'expiresAt')::bigint;
 RETURN e->>'validatorSeal'=k.seal AND issued>=k.issue_from AND issued<k.issue_until AND expires<=k.verify_until;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN false;
END;
$$;
REVOKE ALL ON FUNCTION bfit_key_rotation_fixture.check_key(text,jsonb,jsonb,bigint) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_key_rotation_fixture.check_key(text,jsonb,jsonb,bigint) TO bfit_fixture_key_entry;
RESET ROLE;
