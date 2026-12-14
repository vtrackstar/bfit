ALTER POLICY export_context_consent_read
 ON bfit_training_candidate.consent
 USING (
  account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid)
  AND EXISTS (
   SELECT 1 FROM bfit_account.identity i
   WHERE i.account_id=consent.account_id
     AND i.auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid)
     AND i.lifecycle IN ('active','paused')
  )
 );

ALTER POLICY journal_scope
 ON bfit_training_candidate.customer_journal
 USING (account_id::text=(SELECT current_setting('bfit.training_account',true)))
 WITH CHECK (account_id::text=(SELECT current_setting('bfit.training_account',true)));

ALTER POLICY journal_export_scope
 ON bfit_training_candidate.customer_journal
 USING (
  account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid)
  AND EXISTS (
   SELECT 1 FROM bfit_account.identity i
   WHERE i.account_id=customer_journal.account_id
     AND i.auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid)
     AND i.lifecycle IN ('active','paused')
  )
 );