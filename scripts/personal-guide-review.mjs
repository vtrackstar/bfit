// Deterministic review projection. Not app or website publication authority.
// Retains the original release fingerprint and admission checks in sync-bfit-app-guide.mjs.
export function renderPersonalGuideReview(template, styles, record){
 const fail=m=>{throw Error(m)};
 if(record?.schema!==1||record.status!=="review-only"||record.publicationAdmission!==false||!/^([a-f0-9]{64})$/.test(record.inventorySha256)||record.appUrl!=="https://bfit-app.trainwithbfit.workers.dev/bfit/app/app/index.html"||!Number.isInteger(record.deploymentVersion)||record.deploymentVersion<39)fail("Exact reviewed hosted app evidence required");
 if(record.features?.historicalImport!==false||record.features?.writtenAssessmentCheckout!==false)fail("Held features require a new reviewed guide and actual activation evidence");
 const history=record.historicalImportActivation;
 if(history?.deploymentVersion!==41||history.workerVersionId!=="cbf8a2a8-3a15-493a-b47e-78d5794fd2c4"||history.deploymentId!=="6b0931d4-c5c6-43a7-a844-aebb45c62161"||history.trafficPercent!==100||history.backendVersion!==73||history.signedInSaveVerified!==false||history.historyComparisonVerified!==false)fail("Exact successor history activation and unverified signed-in acceptance required");
 const comparison=record.historicalComparisonActivation;
 if(comparison?.backendVersion!==74||comparison.candidateCommit!=="6a71343d4079d4b4576762db1c9e2d4fe0f1622f"||comparison.focusedChecksPassed!==14||comparison.reportFormats?.join(",")!=="pdf,xlsx"||comparison.sourceReadbackVerified!==true||comparison.signedInReportVerified!==false||comparison.insightsMounted!==false)fail("Exact comparison deployment and acceptance boundary required");
 const insights=record.insightsActivation;
 if(insights?.deploymentVersion!==42||insights.workerVersionId!=="32a9901a-7843-468a-9fe2-4d60eb365228"||insights.deploymentId!=="c049ebce-7b49-404f-86a6-36421019982e"||insights.trafficPercent!==100||insights.backendVersion!==75||insights.candidateCommit!=="085dc6b1b6fe03d97be5c51ed4dd765f97330795"||insights.inventorySha256!=="f5e351a592c2516ac75d92d79f43eceee62103cbbe179132b5ff1bbab062760e"||insights.readbackRun!==53080213649||insights.assetsVerified!==333||insights.insightsMounted!==true||insights.signedInAcceptance!==false)fail("Exact v42 Insights activation and acceptance boundary required");
 if(!["registration","passwordRecovery","plusCheckout","trainingSync","nutritionSync","connectedReporting","memberProgramCheckout"].every(k=>record.features[k]===true))fail("Review changed feature status before regenerating");
 if(record.price?.usdCents!==499||record.price.intervalDays!==30||record.price.taxIncluded!==true||record.price.eligibleDiscountPercent!==10)fail("Review changed commercial terms");
 if(!record.verification?.trim()||record.screenCaptureDate!=="2026-12-27"||!Array.isArray(styles)||styles.length!==3)fail("Missing guide evidence");
 let html=template;
 for(let i=0;i<3;i++){const marker="@@BFIT_GUIDE_CSS_"+i+"@@";if(typeof styles[i]!=="string"||!styles[i].trim()||html.split(marker).length!==2)fail("Missing exact shared design snapshot "+i);html=html.replace(marker,()=>styles[i]);}
 if(/@@BFIT_GUIDE_CSS_/.test(html)||!html.includes(record.appUrl)||!html.includes("Historical workout importing is enabled for eligible Plus accounts. Signed-in saving is still being verified; keep your original files until you confirm the saved results")||!html.includes("Enabled in Insights and PDF/Excel reports; signed-in verification pending")||!html.includes("written assessments is temporarily unavailable")||!html.includes("$4.99")||!html.includes("10%")||!html.includes("December 27 launch preparation"))fail("Guide and reviewed feature status differ");
 return html;
}
