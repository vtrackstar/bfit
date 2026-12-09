-- Read-only hosted session compatibility/negative probe. No credentials or user rows.
-- Run against the explicitly approved sandbox only. False for nonexistent pairs
-- does not prove a valid session, immediate revocation or the final restricted role.
SELECT EXISTS (
 SELECT 1 FROM auth.sessions s JOIN auth.users u ON u.id=s.user_id
 WHERE s.id='00000000-0000-4000-8000-000000000001'::uuid
 AND s.user_id='00000000-0000-4000-8000-000000000002'::uuid
 AND (s.not_after IS NULL OR s.not_after>statement_timestamp())
 AND u.email_confirmed_at IS NOT NULL AND u.is_anonymous IS FALSE
 AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=statement_timestamp())
 AND u.role='authenticated'
) AS eligible;
SELECT r.rolname,has_schema_privilege(r.rolname,'auth','USAGE') AS auth_schema,
 has_column_privilege(r.rolname,'auth.sessions','id','SELECT') AS session_id_read,
 has_column_privilege(r.rolname,'auth.users','id','SELECT') AS user_id_read
FROM pg_roles r WHERE r.rolname IN ('anon','authenticated','bfit_account_enroller','service_role')
ORDER BY r.rolname;
