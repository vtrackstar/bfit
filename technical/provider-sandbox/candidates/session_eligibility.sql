SELECT EXISTS (
 SELECT 1 FROM auth.sessions AS s JOIN auth.users AS u ON u.id=s.user_id
 WHERE s.id=%(session_id)s::uuid AND s.user_id=%(subject)s::uuid
 AND (s.not_after IS NULL OR s.not_after>statement_timestamp())
 AND u.email_confirmed_at IS NOT NULL AND u.is_anonymous IS FALSE
 AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=statement_timestamp())
) AS eligible
