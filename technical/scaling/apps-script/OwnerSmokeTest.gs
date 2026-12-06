/** Candidate one-time owner-only Apps Script smoke test.
 * Run only in a new restricted script project under the verified BFit account.
 * No installed trigger, customer addresses, provider ledger writes or production send path.
 * Requires separate owner authorization. Never log email contents or private credentials.
 */
function bfitOwnerEmailSmokeTest() {
  const owner="trainwithbfit@gmail.com";
  if(String(Session.getEffectiveUser().getEmail()).toLowerCase()!==owner)
    throw Error("Sign in with the BFit business account before authorizing this test.");
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(5000))throw Error("Another test is running.");
  try {
    const properties=PropertiesService.getScriptProperties();
    const key="BFIT_OWNER_EMAIL_SMOKE_V1";
    const prior=properties.getProperty(key);
    if(prior)throw Error("An earlier test is recorded. Review the BFit Sent mailbox before any new attempt.");
    if(MailApp.getRemainingDailyQuota()<1)throw Error("Email quota unavailable.");
    // Reserve before sending. Any failure or crash remains held, no blind retry.
    properties.setProperty(key,"reserved");
    try {
      MailApp.sendEmail({
        to:owner,
        subject:"[BFit owner-only Apps Script QA] Authorization and delivery",
        body:"Coach Bryan, this is a one-time test from the BFit script project. No customer emails are enabled.\n\nBFit Training",
        name:"Coach Bryan"
      });
    } catch (err) {
      properties.setProperty(key,"uncertain");
      throw Error("Delivery is uncertain. Check the BFit Sent mailbox before any further action.");
    }
    properties.setProperty(key,"submitted");
    return "Test submitted to Google. Verify receipt in the BFit inbox.";
  } finally { lock.releaseLock(); }
}
