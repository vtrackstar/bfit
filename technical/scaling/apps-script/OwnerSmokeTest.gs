/** Candidate one-time owner-only Apps Script smoke test.
 * Run only in a new restricted script project under the verified BFit account.
 * No installed trigger, customer addresses, provider ledger writes or production send path.
 * Requires separate owner authorization. Never log email contents or private credentials.
 */
const BFIT_SMOKE_OWNER_ = "trainwithbfit@gmail.com";
const BFIT_SMOKE_KEY_ = "BFIT_OWNER_EMAIL_SMOKE_V1";

function bfitRequireSmokeOwner_() {
  if(String(Session.getEffectiveUser().getEmail()).toLowerCase()!==BFIT_SMOKE_OWNER_)
    throw Error("Sign in with the BFit business account before authorizing this test.");
}

/** Read-only check for the restricted Apps Script editor. */
function bfitOwnerEmailSmokeStatus() {
  bfitRequireSmokeOwner_();
  const prior = PropertiesService.getScriptProperties().getProperty(BFIT_SMOKE_KEY_);
  const state = prior == null ? "unused"
    : ["reserved", "uncertain", "submitted"].includes(prior) ? prior : "review_required";
  const result = { state, remainingDailyRecipients: MailApp.getRemainingDailyQuota() };
  console.log(JSON.stringify(result));
  return result;
}

function bfitOwnerEmailSmokeTest() {
  bfitRequireSmokeOwner_();
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(5000))throw Error("Another test is running.");
  try {
    const properties=PropertiesService.getScriptProperties();
    const key=BFIT_SMOKE_KEY_;
    const prior=properties.getProperty(key);
    if(prior)throw Error("An earlier test is recorded. Review the BFit Sent mailbox before any new attempt.");
    if(MailApp.getRemainingDailyQuota()<1)throw Error("Email quota unavailable.");
    // Reserve before sending. Any failure or crash remains held, no blind retry.
    properties.setProperty(key,"reserved");
    try {
      MailApp.sendEmail({
        to:BFIT_SMOKE_OWNER_,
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
