import assert from "node:assert/strict";
import { chromium } from "playwright";

const origin = "http://127.0.0.1:8788";
const base = origin + "/bfit/app/";
const pageErrors = [];
const browser = await chromium.launch({headless:true, timeout:20000});
const context = await browser.newContext({viewport:{width:390,height:844}});
const page = await context.newPage();
try {
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto(base + "app/import.html");
  await page.locator("#status").waitFor();
  assert.match(await page.locator("#status").textContent(), /Choose your workout file/);
  await page.locator("#program-name").fill("Host qualification sample");
  const csv = [
    "phase,week,day,date,session,exercise,sets,reps,load,load unit,load basis,side basis,rest,rest unit",
    "Prep,1,Monday,2027-01-04,AM,Back squat,2,5,100,lb,combined,total,2,min"
  ].join("\n");
  await page.locator("#workout-file").setInputFiles({
    name:"host-qualification.csv",
    mimeType:"text/csv",
    buffer:Buffer.from(csv,"utf8")
  });
  await page.waitForFunction(() => document.querySelector("#review-file")?.disabled === false);
  assert.match(await page.locator("#status").textContent(), /File loaded/);
  const beforeReview = await page.evaluate(() => ({
    viewport:document.documentElement.clientWidth,
    content:document.documentElement.scrollWidth
  }));
  assert.equal(beforeReview.content <= beforeReview.viewport,true,"Import screen must fit a 390px viewport");

  await page.locator("#review-file").click();
  await page.waitForFunction(() => !document.querySelector("#review-panel")?.classList.contains("hidden"));
  await page.locator('select[data-source-row="2"]').selectOption("loaded-repetitions");
  await page.getByRole("button",{name:"Approve this movement"}).click();
  await page.waitForFunction(() => document.querySelector("#status")?.textContent.includes("Review decisions changed"));
  assert.equal(await page.locator('select[data-source-row="2"]').inputValue(),"loaded-repetitions");
  await page.getByRole("button",{name:"Confirm reviewed selection"}).click();
  await page.waitForFunction(() => document.querySelector("#status")?.textContent.includes("Review selection confirmed"));
  await page.locator("#prepare-program").click();
  await page.waitForFunction(() => document.querySelector("#status")?.textContent.includes("Personal program record validated"));
  assert.equal(await page.locator("#save-panel").isVisible(),true);
  assert.equal(await page.locator("#save-program").isVisible(),true);

  const prepared = await page.evaluate(async () => ({
    overflow:document.documentElement.scrollWidth > document.documentElement.clientWidth,
    databaseNames:(await indexedDB.databases()).map(database=>database.name)
  }));
  assert.equal(prepared.overflow,false,"Review and preparation must not overflow on mobile");
  assert.equal(prepared.databaseNames.includes("bfit-guest-records-v1"),false,
    "Preparing an import must not create or mutate the live guest authority");
  assert.deepEqual(pageErrors,[]);

  await page.goto(base + "app/programs.html");
  await page.locator("#library").waitFor();
  await page.locator("#status").waitFor();
  assert.deepEqual(pageErrors,[]);
  console.log("BFIT_PERSONAL_IMPORT_HOST_BROWSER_PASS " + JSON.stringify({
    viewport:390,
    csvUpload:true,
    sourceReview:true,
    explicitApproval:true,
    programPreparation:true,
    saveButtonShownButNotClicked:true,
    liveAuthorityUntouched:true,
    programLibraryRoute:true
  }));
} finally {
  await context.close();
  await browser.close();
}
