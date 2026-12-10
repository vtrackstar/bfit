-- Local rollback-only pure codec, not a migration, writer or permission grant.
-- The exact existing qa_canonical_nine and qa_delta_fingerprint are dependencies.
CREATE FUNCTION bfit_account.candidate_scope_delta(p_old text,p_next text,p_revision bigint) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE a jsonb; b jsonb; x text; y text; k text; scope text; n integer; pre integer:=0; suf integer:=0; lo integer; hi integer; mid integer; nx integer; ny integer;
BEGIN
 IF p_revision IS NULL OR p_revision NOT BETWEEN 2 AND 16 OR p_old IS NULL OR p_next IS NULL OR octet_length(p_old)>262144 OR octet_length(p_next)>262144 THEN RETURN NULL; END IF;
 a:=p_old::jsonb;b:=p_next::jsonb;
 IF bfit_account.qa_canonical_nine(a) IS DISTINCT FROM p_old OR bfit_account.qa_canonical_nine(b) IS DISTINCT FROM p_next THEN RETURN NULL; END IF;
 SELECT count(*) INTO n FROM jsonb_array_elements(a) l JOIN jsonb_array_elements(b) r ON l->>0=r->>0 WHERE l->>1 IS DISTINCT FROM r->>1;
 IF n<>1 THEN RETURN NULL; END IF;
 SELECT l->>0,l->>1,r->>1 INTO k,x,y FROM jsonb_array_elements(a) l JOIN jsonb_array_elements(b) r ON l->>0=r->>0 WHERE l->>1 IS DISTINCT FROM r->>1;
 scope:=CASE k
  WHEN 'bfit.conditioning.public.v1' THEN 'restored-conditioning-outside-append-v1'
  WHEN 'bfit-50plus-v1' THEN 'restored-50plus-review-append-v1'
  WHEN 'bfit-glutes-v1' THEN 'restored-glutes-review-append-v1'
  WHEN 'bfit-weekend-warrior-v1' THEN 'restored-weekend-completed-append-v1'
  WHEN 'bfit-mobility-draft-v1' THEN 'restored-mobility-stable-practice-v1'
  WHEN 'bfit-first-pushup-v1' THEN 'restored-pushup-session-v1'
  WHEN 'bfit-first-pullup-v1' THEN 'restored-pullup-session-v1'
  WHEN 'bfit-first-pistol-squat-v1' THEN 'restored-pistol-journal-v1'
  WHEN 'bfit-first-5k-dev-v1' THEN 'restored-5k-finalized-session-v1' END;
 IF scope IS NULL THEN RETURN NULL; END IF;
 -- Equality of prefixes/suffixes is monotonic; compare exact UTF8 bytes,
 -- not collation-dependent equivalence. Offsets remain Unicode codepoints.
 nx:=length(x);ny:=length(y);
 lo:=0;hi:=least(nx,ny);
 WHILE lo<hi LOOP
  mid:=(lo+hi+1)/2;
  IF convert_to(left(x,mid),'UTF8')=convert_to(left(y,mid),'UTF8') THEN lo:=mid; ELSE hi:=mid-1; END IF;
 END LOOP;
 pre:=lo;lo:=0;hi:=least(nx,ny)-pre;
 WHILE lo<hi LOOP
  mid:=(lo+hi+1)/2;
  IF convert_to(right(x,mid),'UTF8')=convert_to(right(y,mid),'UTF8') THEN lo:=mid; ELSE hi:=mid-1; END IF;
 END LOOP;
 suf:=lo;
 RETURN jsonb_build_object('revision',p_revision,'scope',scope,'key',k,
  'baseDigest',encode(sha256(convert_to(p_old,'UTF8')),'hex'),'nextDigest',encode(sha256(convert_to(p_next,'UTF8')),'hex'),
  'oldBlob',encode(sha256(convert_to(x,'UTF8')),'hex'),'newBlob',encode(sha256(convert_to(y,'UTF8')),'hex'),
  'prefix',pre,'remove',nx-pre-suf,'insert',substr(y,pre+1,ny-pre-suf));
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range OR untranslatable_character THEN RETURN NULL;
END;
$$;
CREATE FUNCTION bfit_account.candidate_apply_scope_delta(p_raw text,p_event jsonb,p_revision bigint) RETURNS text
LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE a jsonb; x text; y text; k text; pre integer; rem integer; next_raw text;
BEGIN
 IF p_revision IS NULL OR p_revision NOT BETWEEN 2 AND 16 OR p_raw IS NULL OR octet_length(p_raw)>262144 OR jsonb_typeof(p_event) IS DISTINCT FROM 'object' OR octet_length(p_event::text)>1048576 THEN RETURN NULL; END IF;
 a:=p_raw::jsonb;
 IF bfit_account.qa_canonical_nine(a) IS DISTINCT FROM p_raw OR p_event->>'revision' IS DISTINCT FROM p_revision::text OR jsonb_typeof(p_event->'prefix') IS DISTINCT FROM 'number' OR jsonb_typeof(p_event->'remove') IS DISTINCT FROM 'number' OR jsonb_typeof(p_event->'insert') IS DISTINCT FROM 'string' OR p_event->>'prefix' !~ '^[0-9]+$' OR p_event->>'remove' !~ '^[0-9]+$' THEN RETURN NULL; END IF;
 k:=p_event->>'key';pre:=(p_event->>'prefix')::integer;rem:=(p_event->>'remove')::integer;
 SELECT v->>1 INTO x FROM jsonb_array_elements(a) v WHERE v->>0=k;
 IF x IS NULL OR pre IS NULL OR rem IS NULL OR pre<0 OR rem<0 OR pre>length(x) OR rem>length(x)-pre OR octet_length(p_event->>'insert')>262144 THEN RETURN NULL; END IF;
 y:=left(x,pre)||(p_event->>'insert')||substr(x,pre+rem+1);
 SELECT bfit_account.qa_canonical_nine(jsonb_agg(CASE WHEN v->>0=k THEN jsonb_build_array(k,y) ELSE v END)) INTO next_raw FROM jsonb_array_elements(a) v;
 IF next_raw IS NULL OR bfit_account.candidate_scope_delta(p_raw,next_raw,p_revision) IS DISTINCT FROM p_event THEN RETURN NULL; END IF;
 RETURN next_raw;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range OR untranslatable_character THEN RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION bfit_account.candidate_scope_delta(text,text,bigint),bfit_account.candidate_apply_scope_delta(text,jsonb,bigint) FROM PUBLIC;

-- Pure contiguous-chain recovery. Inputs must come from an authenticated
-- owner-scoped reader; this cannot authenticate history or authorize a write.
CREATE FUNCTION bfit_account.candidate_recover_scope_chain(p_anchor jsonb,p_events jsonb,p_target bigint) RETURNS text
LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE raw text; item jsonb; d jsonb; idx bigint:=1; n integer;
BEGIN
 IF p_target IS NULL OR p_target NOT BETWEEN 1 AND 16
 OR jsonb_typeof(p_anchor) IS DISTINCT FROM 'object'
 OR jsonb_typeof(p_events) IS DISTINCT FROM 'array'
 OR octet_length(p_anchor::text)>1048576 OR octet_length(p_events::text)>4194304 THEN RETURN NULL; END IF;
 SELECT count(*) INTO n FROM jsonb_object_keys(p_anchor);
 IF n<>3 OR NOT(p_anchor ?& ARRAY['revision','digest','rows']) OR p_anchor->'revision' IS DISTINCT FROM '1'::jsonb
 OR jsonb_typeof(p_anchor->'digest') IS DISTINCT FROM 'string' OR p_anchor->>'digest' !~ '^[0-9a-f]{64}$'
 OR jsonb_array_length(p_events)<>p_target-1 THEN RETURN NULL; END IF;
 raw:=bfit_account.qa_canonical_nine(p_anchor->'rows');
 IF raw IS NULL OR encode(sha256(convert_to(raw,'UTF8')),'hex') IS DISTINCT FROM p_anchor->>'digest' THEN RETURN NULL; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p_events) LOOP
  idx:=idx+1;
  IF jsonb_typeof(item) IS DISTINCT FROM 'object' THEN RETURN NULL; END IF;
  SELECT count(*) INTO n FROM jsonb_object_keys(item);
  d:=item->'body';
  IF n<>5 OR NOT(item ?& ARRAY['revision','baseDigest','nextDigest','fingerprint','body']) OR item->'revision' IS DISTINCT FROM to_jsonb(idx)
   OR jsonb_typeof(d) IS DISTINCT FROM 'object'
   OR item->'baseDigest' IS DISTINCT FROM d->'baseDigest'
   OR item->'nextDigest' IS DISTINCT FROM d->'nextDigest'
   OR jsonb_typeof(item->'fingerprint') IS DISTINCT FROM 'string'
   OR item->>'fingerprint' IS DISTINCT FROM bfit_account.qa_delta_fingerprint(d) THEN RETURN NULL; END IF;
  raw:=bfit_account.candidate_apply_scope_delta(raw,d,idx);
  IF raw IS NULL THEN RETURN NULL; END IF;
 END LOOP;
 IF idx<>p_target THEN RETURN NULL; END IF;
 RETURN raw;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range OR untranslatable_character THEN RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION bfit_account.candidate_recover_scope_chain(jsonb,jsonb,bigint) FROM PUBLIC;
