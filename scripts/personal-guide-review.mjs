// Deterministic review projection. Not app or website publication authority.
// Retains the original release fingerprint and admission checks in sync-bfit-app-guide.mjs.
export function renderPersonalGuideReview(template, styles, record){
 const fail=m=>{throw Error(m)};
 if(record?.schema!==1||record.status!=="review-only"||record.publicationAdmission!==false||!/^([a-f0-9]{64})$/.test(record.inventorySha256)||record.appUrl!=="https://bfit-app.trainwithbfit.workers.dev/bfit/app/app/index.html"||!Number.isInteger(record.deploymentVersion)||record.deploymentVersion<39)fail("Exact reviewed hosted app evidence required");
 if(record.features?.historicalImport!==false||record.features?.writtenAssessmentCheckout!==false)fail("Held features require a new reviewed guide and actual activation evidence");
 if(!["registration","passwordRecovery","plusCheckout","trainingSync","nutritionSync","connectedReporting","memberProgramCheckout"].every(k=>record.features[k]===true))fail("Review changed feature status before regenerating");
 if(record.price?.usdCents!==499||record.price.intervalDays!==30||record.price.taxIncluded!==true||record.price.eligibleDiscountPercent!==10)fail("Review changed commercial terms");
 if(!record.verification?.trim()||record.screenCaptureDate!=="2026-12-27"||!Array.isArray(styles)||styles.length!==3)fail("Missing guide evidence");
 let html=template;
 for(let i=0;i<3;i++){const marker="@@BFIT_GUIDE_CSS_"+i+"@@";if(typeof styles[i]!=="string"||!styles[i].trim()||html.split(marker).length!==2)fail("Missing exact shared design snapshot "+i);html=html.replace(marker,()=>styles[i]);}
 if(/@@BFIT_GUIDE_CSS_/.test(html)||!html.includes(record.appUrl)||!html.includes("You can review past workouts on this device. Saving them to connected history is not yet available")||!html.includes("written assessments is temporarily unavailable")||!html.includes("$4.99")||!html.includes("10%")||!html.includes("December 27 launch preparation"))fail("Guide and reviewed feature status differ");
 return html;
}
