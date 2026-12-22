import {legacyReview} from './legacy-food-review.mjs';
function testLegacy(review){
 const h=["Food","Serving amount","Unit","Calories","Fat (g)","Carbs (g)","Protein (g)","Source / status"];
 const a=["Sample A",100,"g",100,2,10,8,"Rounded teaching estimate"];
 const b=["Sample B",1,"serving (4 oz)",200,4,20,10,"Official source claim"];
 const c=["Sample C",100,"mL",80,2,10,5,"Unverified"];
 const d=["Sample D",50,"g edible",50,0,0,2,"Label"];
 const e=["Sample E",1,"piece",80,2,10,5,""];
 let n=0;const check=(v,l)=>{if(!v)throw Error(l);n++};
 const x=review([h,a,b,c,d,e,[],[" sample a ",100,"g",100,2,10,8,"example"]],"general");
 check(x.length===6,"blank skip");check(x[0].basisGrams===100,"mass");check(x[3].basisGrams===50,"edible");check(x[1].basisGrams===null,"ounce not assumed");check(x[1].reasons.includes("verify-ounce-means-mass"),"ounce hold");check(x[2].basisGrams===null,"volume");check(x[2].reasons.includes("no-verified-mass-conversion"),"volume hold");check(x[0].sourceClass==="teaching-example","example");check(x[1].sourceClass==="claimed-official","claimed only");check(x[0].reasons.includes("duplicate-name")&&x[5].reasons.includes("duplicate-name"),"both duplicates");check(x.every(y=>!y.releaseEligible),"all held");check(x[3].values.fat_g===0,"real zero");check(x[3].values.fiber_g===null,"unknown");check(x[4].reasons.includes("missing-source"),"missing source");check(x[4].reasons.includes("unsupported-unit"),"unsupported");
 check(review([h,["X",1,"g",null,2,3,4,"Source"]],"custom")[0].reasons.includes("invalid-or-missing-macros"),"missing kcal");check(review([h,["X",1,"g","100",2,3,4,"Source"]],"custom")[0].reasons.includes("invalid-or-missing-macros"),"string kcal");check(review([h,["X",-1,"g",100,2,3,4,"Source"]],"custom")[0].reasons.includes("invalid-serving"),"bad serving");
 let rejected=false;try{review([["Wrong"],a],"general")}catch{rejected=true}check(rejected,"schema mismatch");return n;
}
console.log(testLegacy(legacyReview)+' assertions passed');
