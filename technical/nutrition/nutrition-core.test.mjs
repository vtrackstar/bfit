import * as engine from './nutrition-core.mjs';
function testEngine(api){
 const {normalizeFood,scaleFood,note,recipe,summarize,searchFoods}=api;
 const base={id:"sample-rice-cooked",version:"v1",name:"Sample rice",state:"cooked",source:{kind:"fixture",record:"synthetic-A",revision:"1"},basisGrams:100,nutrients:{kcal:130,protein_g:3,carbs_g:28,fat_g:0.5,fiber_g:null,sodium_mg:0},portions:[{id:"cup",label:"1 sample cup",grams:160,evidence:"synthetic portion only"}]};
 const second={...base,id:"sample-beans",name:"Sample légume",nutrients:{kcal:200,protein_g:10,carbs_g:20,fat_g:6,fiber_g:8,sodium_mg:50},portions:[]};
 let n=0;const check=(x,label)=>{if(!x)throw Error(label);n++};
 const near=(a,b)=>Math.abs(a-b)<1e-8;
 const throws=(fn,label)=>{let caught=false;try{fn()}catch(e){caught=true}check(caught,label)};
 const a=scaleFood(base,150,"g");check(near(a.nutrients.kcal,195),"150 g kcal");check(near(a.nutrients.protein_g,4.5),"protein");check(a.nutrients.fiber_g===null,"missing fiber");check(a.nutrients.sodium_mg===0,"known zero");
 check(near(scaleFood(base,0.5,"cup").grams,80),"half cup");check(near(scaleFood(base,1,"oz").grams,28.349523125),"mass ounce");
 check(near(scaleFood({...base,basisGrams:50},100,"g").nutrients.kcal,260),"label basis");
 throws(()=>scaleFood(base,1,"ml"),"unverified volume");throws(()=>scaleFood(second,1,"cup"),"no borrowed portion");throws(()=>scaleFood(base,-1,"g"),"negative");throws(()=>scaleFood(base,0,"g"),"zero");throws(()=>scaleFood(base,"2","g"),"numeric string");throws(()=>scaleFood(base,Infinity,"g"),"infinity");throws(()=>scaleFood(base,NaN,"g"),"nan");throws(()=>scaleFood(base,100000,"cup"),"bounds");
 throws(()=>normalizeFood({...base,source:{kind:"reference",record:"",revision:"1"}}),"source missing");
 throws(()=>normalizeFood({...base,nutrients:{kcal:-1}}),"negative nutrient");throws(()=>normalizeFood({...base,nutrients:{kcal:"130"}}),"numeric string nutrient");
 throws(()=>normalizeFood({...base,portions:[...base.portions,...base.portions]}),"duplicate portion");
 const raw={...base,id:"sample-rice-raw",state:"raw",portions:[]};throws(()=>scaleFood(raw,1,"cup"),"raw no cooked portion");
 const b=scaleFood(second,100,"g"),r=recipe([a,b],4,1);
 check(near(r.whole.kcal.total,395),"recipe total");check(near(r.nutrients.kcal,98.75),"recipe portion");check(near(r.nutrients.protein_g,3.625),"recipe protein");check(r.nutrients.fiber_g===null,"recipe missing");check(r.whole.fiber_g.knownSubtotal===8,"recipe known subtotal");
 check(near(recipe([a,b],4,0.5).nutrients.kcal,49.375),"half serving");throws(()=>recipe([a,b],0,1),"zero yield");throws(()=>recipe([a,b],4,5),"over yield");throws(()=>recipe([],4,1),"empty recipe");throws(()=>recipe([r],4,1),"nested unsupported");
 const c=note("Family dinner","one plate");check(c.nutrients.kcal===null,"note unknown");check(summarize([a,c]).nutrients.kcal.total===null,"unknown not zero");check(summarize([a,c]).nutrients.kcal.knownSubtotal===195,"partial subtotal");check(summarize([]).nutrients.kcal.total===null,"empty not zero");check(summarize([a,b]).entryCount===2,"logged entries");
 check(summarize([{...a,nutrients:{kcal:1}}]).nutrients.kcal.total===195,"recompute imported derived value");
 base.nutrients.kcal=999;check(summarize([a]).nutrients.kcal.total===195,"historical snapshot");base.nutrients.kcal=130;
 check(searchFoods([base,raw,second],"legume")[0].id===second.id,"accent search");check(searchFoods([base,raw,second],"rice cooked").length===1,"prep state search");check(searchFoods([base,raw,second],"rice").length===2,"distinct food states");
 throws(()=>searchFoods([base,base],"rice"),"duplicate versions");check(searchFoods([base,second],"unknown").length===0,"no result");
 check(normalizeFood({...base,nutrients:{kcal:0}}).nutrients.protein_g===null,"absent nutrient");check(near(scaleFood({...base,nutrients:{kcal:123,protein_g:1,carbs_g:1,fat_g:1}},100,"g").nutrients.kcal,123),"source calories not forced macro math");
 return n;
}
console.log(testEngine(engine)+' assertions passed');
