-- Reviewed candidate only: apply after exact-head local regression passes.
-- No new grants, roles, table writes or exposure changes.
ALTER POLICY enrollment_read ON bfit_account.identity
 USING (auth_subject = (SELECT nullif(current_setting('bfit.enrollment_subject', true),'')::uuid));
ALTER POLICY enrollment_insert ON bfit_account.identity
 WITH CHECK (auth_subject = (SELECT nullif(current_setting('bfit.enrollment_subject', true),'')::uuid)
 AND lifecycle = 'active' AND revision = 1);
