-- Read-only operational inspection; no client identifiers or raw training/auth data.
SELECT pg_database_size(current_database()) AS database_bytes,
       pg_total_relation_size('bfit_account.identity') AS account_table_and_index_bytes,
       current_setting('server_version') AS postgres_version;
SELECT n.nspname AS schema_name,c.relname AS table_name,
       c.relrowsecurity AS rls_enabled,c.relforcerowsecurity AS rls_forced,
       c.reltuples::bigint AS estimated_rows
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='bfit_account' AND c.relkind='r'
ORDER BY c.relname;
SELECT role_name,has_schema_privilege(role_name,'bfit_account','USAGE') AS schema_usage,
       has_column_privilege(role_name,'bfit_account.identity','account_id','SELECT') AS account_id_read,
       has_column_privilege(role_name,'bfit_account.identity','auth_subject','SELECT') AS subject_read,
       has_column_privilege(role_name,'bfit_account.identity','auth_subject','INSERT') AS subject_insert,
       has_table_privilege(role_name,'bfit_account.identity','UPDATE,DELETE,TRUNCATE') AS broad_mutation
FROM (VALUES ('anon'),('authenticated'),('service_role'),('bfit_account_enroller')) AS roles(role_name)
ORDER BY role_name;
SELECT policyname,roles,cmd,qual,with_check FROM pg_policies
WHERE schemaname='bfit_account' AND tablename='identity' ORDER BY policyname;
