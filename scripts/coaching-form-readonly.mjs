// Public coaching form read-only prelaunch inspection.
// Does not fill in answers, sign in, submit responses, or trigger any automations.
// Intended to reveal whether visitors can see both plans and their details.
import { chromium } from 'playwright';
import { INQUIRY_URL as FORM_URL, classifyInquiry } from './coaching-inquiry-contract.mjs';
let outcome = 'review';
let browser;
try {
  browser = await chromium.launch({headless:true});
  const page = await browser.newPage({viewport:{width:390,height:844},locale:'en-US'});
  const response = await page.goto(FORM_URL,{waitUntil:'domcontentloaded',timeout:35000});
  await page.waitForTimeout(1800);
  const finalUrl = page.url();
  const title = await page.title();
  const text = await page.locator('body').innerText({timeout:10000});
  const lines = text.split(/\n+/).map(x=>x.trim()).filter(Boolean);
  const hints = lines.filter(x=>/premium|elite|[$£€]|per month|\/month|monthly|check-in|video feedback|exercise clip|onboarding|call|pricing|nutrition|coaching plan|which plan|individual coaching/i.test(x)).slice(0,70);
  const observed = {
    httpStatus:response?.status(),
    finalHost:new URL(finalUrl).host,
    title,
    visibleTextLength:text.length,
    premiumVisible:/\bPremium\b/i.test(text),
    eliteVisible:/\bElite\b/i.test(text),
    signInObstacle:/sign in to continue|you need permission|request access|you must sign in|access denied|form is no longer accepting responses/i.test(text),
    monthlyPricesPresent:/\$\s?\d{2,4}\s*\/\s*month/i.test(text),
    publicPlanLines:hints.map(line=>line.replace(/\$\s?\d{2,4}(?:\/month|\/mo| a month)?/gi,'[pricing shown in form]'))
  };
  console.log('COACHING FORM READ-ONLY FINDINGS (publicly visible text; no submission)');
  console.log(JSON.stringify(observed,null,2));
  outcome = classifyInquiry({ text, finalUrl, status: response?.status(), premiumVisible: observed.premiumVisible, eliteVisible: observed.eliteVisible, signInObstacle: observed.signInObstacle });
  if(outcome === 'blocked') {
    console.log('BLOCKER: Google Forms reports that the public inquiry is closed or unavailable. Verify owner settings before release.');
  }else if(outcome === 'open'){
    console.log('Form appears open and both plan names are visible. Test submission and notification delivery separately.');
  }else{
    console.warn('REVIEW: Form status or both plan names could not be confirmed in a signed-out browser.');
  }
  await page.close();
} catch(error){
  console.warn('REVIEW: Public form browser inspection was inconclusive: '+error.message);
} finally {
  if(browser) await browser.close();
}
if(outcome === 'blocked') process.exitCode = 1;
console.log('Not tested: response submission, Zapier branching, notification emails, payment, or client enrollment.');
