import {empty,apply,day} from './diary-core.mjs';
import {history,periodOverview} from './diary-history.mjs';
import {connectPreview} from './full-preview-bridge.mjs';
import {searchPage,describeFood,recentFoods} from './food-search.mjs';
import {scaleFood,scaleServing,note,recipe,recheck,summarize} from './nutrition-core.mjs';
const $=id=>document.getElementById(id);
const create=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;};
const button=(text,fn)=>{const b=create("button",text);b.type="button";b.addEventListener("click",fn);return b;};
const fixture=(id,name,kind,basis,nutrients)=>({id,version:"v1",name,state:"prepared",source:{kind:"fixture",record:id,revision:"1"},...(kind==="mass"?{basisGrams:basis,portions:[]}:{basis}),nutrients});
const catalog=[
 fixture("sample-rice","Sample rice","mass",100,{kcal:130,protein_g:3,carbs_g:28,fat_g:0.5}),
 fixture("sample-chicken","Sample chicken","mass",100,{kcal:165,protein_g:31,carbs_g:0,fat_g:3.6}),
 fixture("sample-drink","Sample milk","native",{unit:"mL",amount:240,label:"240 mL"},{kcal:120,protein_g:8,carbs_g:12,fat_g:5}),
 fixture("sample-beans","Sample beans","native",{unit:"serving",amount:1,label:"1 sample serving"},{kcal:130,protein_g:8,carbs_g:22,fat_g:1.5})
];
// Fictional portion weights exercise the UI without admitting held USDA records.
catalog[0].portions=[{id:"sample-cup",label:"1 cup, cooked",grams:160,evidence:"Fictional sample portion"}];
catalog[1].portions=[{id:"sample-piece",label:"1 piece",grams:85,evidence:"Fictional sample portion"}];
let state=empty(),selected=null,editing=null,editBaseline=null,seq=0,filter="all",searchLimit=30,lastRemoval=null;const favorite=new Set(),recipes=[];
const favoriteKey=f=>JSON.stringify([f.id,f.version]);
function readFavorites(bundle){favorite.clear();for(const f of bundle.nutrition.favorites??[])favorite.add(favoriteKey(f));}let ingredients=[],activeRecipeTemplate="",pendingRecipeTemplate=null;
const shared=connectPreview("diary");
if(shared?.referenceFoods)catalog.splice(0,catalog.length,...shared.referenceFoods.map(f=>describeFood(f).food));
const referenceCount=catalog.length;
let sharedVersion=await shared?.read()??null;
if(sharedVersion){readFavorites(sharedVersion.bundle);state=sharedVersion.bundle.nutrition.diary;catalog.push(...sharedVersion.bundle.nutrition.customFoods);recipes.push(...sharedVersion.bundle.nutrition.recipes);}
const uid=()=>shared?"preview-"+crypto.randomUUID():"preview-"+(++seq);
const dt=new Date();$("date").value=[dt.getFullYear(),String(dt.getMonth()+1).padStart(2,"0"),String(dt.getDate()).padStart(2,"0")].join("-");
let activeDay=$("date").value,pendingNavigation=null;
const status=t=>{$("status").textContent=t};
const number=id=>{const v=$(id).value;return v.trim()===""?null:Number(v);};
async function sharedWrite(command){
 const r=await shared.apply(sharedVersion.sharedRevision,sharedVersion.bundle.revision,command);
 if(!r.ok)throw Error(r.error||"shared-save");
 sharedVersion=await shared.read();readFavorites(sharedVersion.bundle);state=sharedVersion.bundle.nutrition.diary;
}
const customFoods=()=>catalog.filter(f=>f.source.kind==="user-estimate");
const localToday=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
const act=async(a,library=null)=>{if(shared)await sharedWrite(library?{type:"diary-with-library",action:a,...library}:{type:"diary",action:a});else state=apply(state,state.revision,a,{today:localToday()});lastRemoval=null;render();};
async function saveLibrary(foods,nextRecipes){if(shared)await sharedWrite({type:"save-library",customFoods:foods,recipes:nextRecipes});}
if(shared){
 const intro=document.querySelector("main > p");if(intro)intro.textContent=shared.referenceFoods?"Fictional device-test records only. USDA Agricultural Research Service, FoodData Central reference estimates; match preparation and portion. Not a public catalog.":shared.persistent?"Fictional persistent diagnostic only. Sample records survive reload.":"Combined sample. Use made-up information only. Switching sections keeps the sample; reloading the whole rehearsal clears it.";
 for(const a of document.querySelectorAll("main a[href]")){if(!a.getAttribute("href").startsWith("#")){a.target="_blank";a.rel="noopener noreferrer";}}
 window.addEventListener("bfit-sample-refresh",async()=>{if(saving)return;let next;try{next=await shared.read();}catch{status("Records unavailable. Review before saving.");return;}if(saving)return;if(next.sharedRevision===sharedVersion.sharedRevision)return;const changed=JSON.stringify(next.bundle.nutrition.customFoods)!==JSON.stringify(sharedVersion.bundle.nutrition.customFoods)||JSON.stringify(next.bundle.nutrition.recipes)!==JSON.stringify(sharedVersion.bundle.nutrition.recipes);sharedVersion=next;readFavorites(next.bundle);state=next.bundle.nutrition.diary;if(changed){catalog.splice(referenceCount,catalog.length-referenceCount,...next.bundle.nutrition.customFoods);recipes.splice(0,recipes.length,...next.bundle.nutrition.recipes);refreshIngredients();refreshRecipes();}search();render();});
}
let saving=false;
async function safe(fn){if(saving)return;saving=true;const main=document.querySelector("main");try{if(main)main.setAttribute("aria-busy","true");await fn();}catch(e){status("Couldn’t complete that action. Review your records before trying again.");}finally{saving=false;main?.removeAttribute("aria-busy");}}
const normalize=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
function setMode(){const m=$("mode").value;for(const p of ["note","search","custom","recipe"]){const panel=$(p+"-panel");panel.hidden=p!==m;for(const control of panel.querySelectorAll("input,select,button"))control.disabled=p!==m;} }
function unitChoices(f,control){
 control.replaceChildren();
 const units=f.basis?[{id:f.basis.unit,label:f.basis.unit}]:[{id:"g",label:"Grams (g)"},{id:"oz",label:"Ounces (oz)"},...f.portions.map(p=>({id:p.id,label:p.label+" ("+p.grams+" g)"}))];
 for(const u of units){const o=create("option",u.label);o.value=u.id;control.append(o);}
}
function defaultAmount(f,unit){return f.basis?f.basis.amount:unit==="g"?f.basisGrams:1;}
function amountHint(f,prefix){
 const output=$(prefix+"-measure"),unit=$(prefix+"-unit").value;
 output.textContent="";
 if(!f)return;
 const p=f.portions?.find(p=>p.id===unit);
 if(p)output.textContent="1 listed portion = "+p.label+" ("+p.grams+" g). Enter 0.5 for half.";
 else if(f.basis)output.textContent="Reference amount: "+f.basis.label+".";
 else if(unit==="oz")output.textContent="Use weight in ounces, not fluid ounces.";
}
function choose(f){selected=f;$("chosen").textContent=f.name+" — "+describeFood(f).detail;unitChoices(f,$("food-unit"));$("food-amount").value=defaultAmount(f,$("food-unit").value);amountHint(f,"food");}
function search(){
 for(const [id,kind] of [["recent","recent"],["favorites","favorite"],["all-foods","all"]])$(id).setAttribute("aria-pressed",String(filter===kind));
 const pool=filter==="recent"?recentFoods(catalog,state.entries):filter==="favorite"?catalog.filter(f=>favorite.has(favoriteKey(f))):catalog;
 const result=searchPage(pool,$("query").value,{limit:Math.min(searchLimit,100),order:filter==="recent"?"input":"relevance"}),rows=result.rows;
 $("search-count").textContent=result.total?"Showing "+rows.length+" of "+result.total+" foods":"";
 $("more-foods").hidden=!result.hasMore||searchLimit>=100;
 if(result.hasMore&&searchLimit>=100)$("search-count").textContent+=". Try a more specific search to see other foods.";
 $("more-foods").disabled=$("mode").value!=="search";
 $("results").replaceChildren();
 if(!rows.length){
  const li=create("li"),message=create("p",filter==="recent"?"No recent foods match.":filter==="favorite"?"No favorites match.":"No foods found. Try another name or write a food note.");
  message.style.flexBasis="100%";li.append(message);
  if(filter!=="all")li.append(button("Search all sample foods",()=>{filter="all";searchLimit=30;search();$("query").focus();}));
  else li.append(button("Write a food note instead",()=>{if(!$("note-name").value.trim())$("note-name").value=$("query").value.trim();$("mode").value="note";setMode();$("note-name").focus();status("Use a note when the food or its nutrition is unknown.");}));
  for(const b of li.querySelectorAll("button"))b.disabled=$("mode").value!=="search";
  $("results").append(li);return;
 }
 for(const {food:f,detail} of rows){
  const li=create("li"),pick=button(f.name,()=>{choose(f);$("food-amount").focus();}),fav=button(favorite.has(favoriteKey(f))?"Remove favorite":"Add favorite",()=>safe(async()=>{
   const key=favoriteKey(f),value=!favorite.has(key);
   if(shared){await sharedWrite({type:"favorite",id:f.id,version:f.version,value});}else if(value)favorite.add(key);else favorite.delete(key);search();
   // Preserve keyboard position when the list is replaced; removing a favorite may hide its row.
   const replacement=Array.from($("results").querySelectorAll("button[data-favorite-id]")).find(b=>b.dataset.favoriteId===f.id);
   (replacement??$("favorites")).focus();
  }));
  fav.dataset.favoriteId=f.id;fav.setAttribute("aria-pressed",String(favorite.has(favoriteKey(f))));
  const info=create("p",detail,"muted");info.style.flexBasis="100%";info.style.margin="0";fav.disabled=$("mode").value!=="search";pick.disabled=fav.disabled;fav.setAttribute("aria-label",(favorite.has(favoriteKey(f))?"Remove favorite: ":"Add favorite: ")+f.name);li.append(pick,fav,info);$("results").append(li);
 }
}
function itemName(x){return x.kind==="note"?x.text:x.kind==="recipe"?x.name:x.food.name;}
function itemAmount(x){
 if(x.kind==="note")return x.portionNote;
 if(x.kind==="recipe")return x.servingsEaten+" servings";
 const p=x.food.portions?.find(p=>p.id===x.unit);
 return p?x.qty+" × "+p.label+" ("+Number(x.grams.toFixed(2))+" g)":x.qty+" "+x.unit;
}
const fields=[["kcal","Calories","kcal"],["protein_g","Protein","g"],["carbs_g","Carbs","g"],["fat_g","Fat","g"]];
function showTotals(summary){const el=create("div");if(!summary||summary.entryCount===0)return el;el.append(create("p","Estimated nutrition for logged foods", "muted"));for(const [k,label,unit] of fields){const v=summary.nutrients[k];el.append(create("p",label+": "+(v.total===null?(v.missingItems===summary.entryCount?"Not available":Number(v.knownSubtotal.toFixed(1))+" "+unit+" from known entries; total unknown"):Number(v.total.toFixed(1))+" "+unit)));}return el;}
function resetEdit(){editing=null;editBaseline=null;cancelNavigation();ingredients=[];activeRecipeTemplate="";cancelRecipeReplacement();$("ingredient-note").value="";$("recipe-name").value="";$("recipe-yield").value="4";$("recipe-eaten").value="1";$("keep-recipe").checked=false;$("recipe-template").value="";$("keep-custom").checked=false;for(const field of ["custom-name","kcal","protein","carbs","fat"])$(field).value="";$("basis").value="1";$("basis-unit").value="serving";$("custom-amount").value="1";renderIngredients();$("log-heading").textContent="What did you eat?";$("save-entry").textContent="Save food";$("cancel-edit").hidden=true;$("note-name").value="";$("note-portion").value="";selected=null;$("chosen").textContent="Choose a food to see its serving.";$("food-amount").value="";$("food-unit").replaceChildren();amountHint(null,"food");recipeEstimate();}
function edit(e){resetEdit();editing=e.id;editBaseline=JSON.stringify(e);activeDay=e.date;$("date").value=e.date;$("meal").value=e.meal;$("log-heading").textContent="Edit food";$("save-entry").textContent="Save changes";$("cancel-edit").hidden=false;const x=e.item;if(x.kind==="note"){$("mode").value="note";$("note-name").value=x.text;$("note-portion").value=x.portionNote;}else if(x.kind==="food"||x.kind==="serving"){$("mode").value="search";choose(x.food);$("food-amount").value=x.qty;$("food-unit").value=x.unit;amountHint(x.food,"food");if(!catalog.some(f=>f.id===x.food.id&&f.version===x.food.version))$("chosen").textContent+=" · Original logged food";}else if(x.kind==="recipe"){$("mode").value="recipe";$("recipe-name").value=x.name;ingredients=x.ingredients.map(recheck);$("recipe-yield").value=x.yieldServings;$("recipe-eaten").value=x.servingsEaten;$("recipe-template").value="";activeRecipeTemplate="";cancelRecipeReplacement();$("keep-recipe").checked=false;renderIngredients();}else{resetEdit();status("Could not open this food.");return;}setMode();search();$("meal").focus();}
function render(){if(filter==="recent")search();$("undo-remove").hidden=!lastRemoval||lastRemoval.revision!==state.revision;renderLibrary();recipeEstimate();renderFoodHistory();const d=day(state,$("date").value);renderDayConfirmation(d);$("show-numbers").checked=state.showNumbers;$("daily-total").replaceChildren(showTotals(d.summary));$("history").replaceChildren();for(const g of d.groups){const part=create("div");part.append(create("h3",g.meal));if(!g.entries.length)part.append(create("p","Nothing logged yet.","muted"));for(const e of g.entries){const row=create("div",undefined,"entry"),actions=create("div",undefined,"row");row.append(create("p",itemName(e.item)),create("p",itemAmount(e.item),"muted"));actions.append(button("Edit",()=>requestEdit(e.id)),button("Remove",()=>safe(async()=>{if(editing===e.id){status("Save or cancel your edit before removing this food.");$("cancel-edit").focus();return;}await act({type:"delete",id:e.id});lastRemoval={entry:e,revision:state.revision};$("undo-remove").hidden=false;status("Food removed from this day. You can undo this removal.");$("undo-remove").focus();})));row.append(actions);part.append(row);}if(g.summary)part.append(showTotals(g.summary));$("history").append(part);}$("saved-list").replaceChildren();for(const m of state.savedMeals){const row=create("div",undefined,"entry");row.append(create("p",m.name),create("p",m.items.length+" foods","muted"),button("Copy to selected day and meal",()=>safe(async()=>{await act({type:"copy-meal",id:m.id,newIds:m.items.map(uid),date:$("date").value,meal:$("meal").value});status("Meal copied. You can edit its foods.");})),button("Remove saved meal",()=>safe(async()=>{await act({type:"delete-meal",id:m.id});status("Saved meal removed; logged foods are unchanged.");})));$("saved-list").append(row);}}
$("log-form").addEventListener("submit",ev=>{ev.preventDefault();safe(async()=>{let item;const mode=$("mode").value;if(mode==="note")item=note($("note-name").value,$("note-portion").value);else if(mode==="search"){if(!selected)throw Error("choose food");item=selected.basis?scaleServing(selected,number("food-amount"),$("food-unit").value):scaleFood(selected,number("food-amount"),$("food-unit").value);}else if(mode==="recipe"){item=recipe(ingredients,number("recipe-yield"),number("recipe-eaten"),$("recipe-name").value.trim());}else{const name=$("custom-name").value.trim(),amount=number("basis"),unit=$("basis-unit").value;if(!name)throw Error("name");const nutrients={kcal:number("kcal"),protein_g:number("protein"),carbs_g:number("carbs"),fat_g:number("fat")};const f={id:uid(),version:"v1",name,state:"unknown",source:{kind:"user-estimate",record:"sample-label",revision:"1"},nutrients};item=unit==="g"?scaleFood({...f,basisGrams:amount,portions:[]},number("custom-amount"),unit):scaleServing({...f,basis:{unit,amount,label:amount+" "+unit}},number("custom-amount"),unit);}
 if(editing!==null&&JSON.stringify(state.entries.find(e=>e.id===editing))!==editBaseline){status("This logged food changed. Cancel your edit and open the latest entry.");return;}
 const id=editing??uid();if(mode==="custom"&&$("keep-custom").checked&&customFoods().length>=200)throw Error("food limit");if(mode==="recipe"&&$("keep-recipe").checked&&recipes.length>=100)throw Error("recipe limit");const keepFood=mode==="custom"&&$("keep-custom").checked,keepRecipe=mode==="recipe"&&$("keep-recipe").checked;
 const savedRecipe=keepRecipe?{id:uid(),name:item.name,ingredients:item.ingredients.map(recheck),yieldServings:item.yieldServings}:null;
 const library=keepFood||keepRecipe?{customFoods:keepFood?[...customFoods(),item.food]:customFoods(),recipes:keepRecipe?[...recipes,savedRecipe]:recipes}:null;
 await act({type:editing?"edit":"add",entry:{id,date:$("date").value,meal:$("meal").value,item}},library);
 if(keepFood){catalog.push(item.food);refreshIngredients();renderLibrary();}
 if(keepRecipe){recipes.push(savedRecipe);refreshRecipes();renderLibrary();}resetEdit();search();status("Food saved in this sample.");});});
$("mode").addEventListener("change",()=>{setMode();search();recipeEstimate();});$("query").addEventListener("input",()=>{searchLimit=30;search();});$("clear-food-search").addEventListener("click",()=>{$("query").value="";searchLimit=30;search();$("query").focus();});$("more-foods").addEventListener("click",()=>{searchLimit=Math.min(100,searchLimit+30);search();});
for(const [id,kind] of [["recent","recent"],["favorites","favorite"],["all-foods","all"]])$(id).addEventListener("click",()=>{filter=kind;searchLimit=30;search();});
$("show-numbers").addEventListener("change",()=>safe(async()=>await act({type:"show-numbers",value:$("show-numbers").checked})));
$("history-range").addEventListener("change",()=>{$("food-history-section").querySelector("summary").textContent=$("history-range").value==="30"?"My last 30 days":"My last seven days";renderFoodHistory();});
function renderDayConfirmation(d){
 const count=d.groups.reduce((n,g)=>n+g.entries.length,0),control=$("confirm-day");
 control.textContent=d.confirmed?"Reopen day":"Done logging for this day";
 control.disabled=!count||d.date>localToday();
 $("day-confirmation-state").textContent=d.confirmed?"Day marked done by you.":count?"Day not marked done.": "No food entries yet.";
}
$("confirm-day").addEventListener("click",()=>safe(async()=>{
 const selectedDay=$("date").value,d=day(state,selectedDay);
 if(!d.confirmed&&hasDraft()){status("Save or cancel your unfinished food entry before marking this day done.");return;}
 await act({type:"confirm-day",date:selectedDay,value:!d.confirmed});
 status(d.confirmed?"Day reopened.":"Day marked done. This confirms logging, not nutritional adequacy.");
}));
function hasDraft(){
 return editing!==null||selected!==null||["note-name","note-portion","custom-name","kcal","protein","carbs","fat"].some(id=>$(id).value.trim()!=="")||$("keep-custom").checked||recipeDraftExists();
}
function cancelNavigation(){pendingNavigation=null;$("draft-navigation").hidden=true;}
function requestNavigation(next){
 pendingNavigation=next;$("draft-navigation").hidden=false;
 $("draft-navigation-message").textContent=next.type==="day"?"Change to another day? Save your current entry first, or discard the unfinished entry.":"Open another logged food? Save your current entry first, or discard the unfinished entry.";
 $("keep-entry-draft").focus();
}
function setDay(value){activeDay=value;$("date").value=value;render();}
function requestEdit(id){
 const entry=state.entries.find(e=>e.id===id);if(!entry){status("That food is no longer available.");return;}
 if(hasDraft()){requestNavigation({type:"edit",id});return;}
 edit(entry);
}
$("keep-entry-draft").addEventListener("click",()=>{cancelNavigation();$("save-entry").focus();status("Current entry kept.");});
$("discard-entry-draft").addEventListener("click",()=>safe(async()=>{
 const next=pendingNavigation;if(!next)return;
 if(next.type==="day"){resetEdit();setDay(next.value);}
 else{const entry=state.entries.find(e=>e.id===next.id);if(!entry){cancelNavigation();status("That food is no longer available. Your draft was kept.");return;}edit(entry);}
 status("Unfinished entry discarded.");
}));
$("date").addEventListener("change",()=>safe(async()=>{
 const next=$("date").value;$("date").value=activeDay;
 if(!next){status("Choose a day to continue.");return;}
 if(next===activeDay){cancelNavigation();return;}
 if(hasDraft()){requestNavigation({type:"day",value:next});return;}
 resetEdit();setDay(next);
}));$("undo-remove").addEventListener("click",()=>safe(async()=>{if(!lastRemoval||lastRemoval.revision!==state.revision)throw Error("undo unavailable");const entry=lastRemoval.entry;if(hasDraft()&&entry.date!==activeDay){status("Save or cancel your current entry before restoring food on another day.");return;}activeDay=entry.date;$("date").value=entry.date;await act({type:"add",entry});status("Food restored to its original day and meal.");$("start-log").focus();}));
$("start-log").addEventListener("click",()=>{$("meal").focus();});$("cancel-edit").addEventListener("click",()=>{resetEdit();status("Edit canceled.");$("start-log").focus();});
$("save-meal").addEventListener("click",()=>safe(async()=>{const ids=state.entries.filter(e=>e.date===$("date").value&&e.meal===$("meal").value).map(e=>e.id);await act({type:"save-meal",id:uid(),name:$("saved-name").value,entryIds:ids});$("saved-name").value="";status("Meal saved for next time in this sample.");}));
function refreshIngredients(){
 const previous=$("ingredient").value,unit=$("ingredient-unit").value,amount=$("ingredient-amount").value;
 $("ingredient").replaceChildren();for(const f of catalog){const o=create("option",f.name);o.value=f.id;$("ingredient").append(o);}
 if(catalog.some(f=>f.id===previous))$("ingredient").value=previous;
 ingredientUnits();
 if(previous===$("ingredient").value&&Array.from($("ingredient-unit").options).some(o=>o.value===unit)){$("ingredient-unit").value=unit;$("ingredient-amount").value=amount;amountHint(catalog.find(f=>f.id===previous),"ingredient");}
}
function ingredientUnits(){const f=catalog.find(x=>x.id===$("ingredient").value);$("ingredient-unit").replaceChildren();if(!f){amountHint(null,"ingredient");return;}unitChoices(f,$("ingredient-unit"));$("ingredient-amount").value=defaultAmount(f,$("ingredient-unit").value);amountHint(f,"ingredient");}
function renderIngredients(){recipeEstimate();$("ingredient-list").replaceChildren();if(!ingredients.length)$("ingredient-list").append(create("p","No ingredients added yet.","muted"));for(const [i,x] of ingredients.entries()){const row=create("div",undefined,"entry"),remove=button("Remove ingredient",()=>{ingredients.splice(i,1);renderIngredients();$("ingredient").focus();status("Ingredient removed.");});remove.disabled=$("mode").value!=="recipe";remove.setAttribute("aria-label","Remove ingredient: "+itemName(x));row.append(create("p",itemName(x)+" — "+itemAmount(x)),remove);$("ingredient-list").append(row);}}
function refreshRecipes(){
 $("recipe-template").replaceChildren();const blank=create("option","Start a new recipe");blank.value="";$("recipe-template").append(blank);
 for(const r of recipes){const o=create("option",r.name);o.value=r.id;$("recipe-template").append(o);}
 if(activeRecipeTemplate&&!recipes.some(r=>r.id===activeRecipeTemplate))activeRecipeTemplate="";
 $("recipe-template").value=activeRecipeTemplate;
 if(pendingRecipeTemplate!==null&&pendingRecipeTemplate!==""&&!recipes.some(r=>r.id===pendingRecipeTemplate))cancelRecipeReplacement();
}
function cancelRecipeReplacement(){pendingRecipeTemplate=null;$("recipe-replace-confirm").hidden=true;}
function recipeDraftExists(){return ingredients.length>0||$("recipe-name").value.trim()!==""||$("ingredient-note").value.trim()!==""||$("recipe-yield").value!=="4"||$("recipe-eaten").value!=="1"||$("keep-recipe").checked;}
function loadRecipeTemplate(id){
 const r=recipes.find(x=>x.id===id);if(id&&!r){status("That saved recipe is no longer available.");cancelRecipeReplacement();return;}
 cancelRecipeReplacement();activeRecipeTemplate=id;$("recipe-template").value=id;
 ingredients=r?r.ingredients.map(recheck):[];$("recipe-name").value=r?r.name:"";$("recipe-yield").value=r?r.yieldServings:4;$("recipe-eaten").value=1;$("keep-recipe").checked=false;$("ingredient-note").value="";renderIngredients();
 $("recipe-name").focus();
}
function requestRecipeTemplate(id){
 $("recipe-template").value=activeRecipeTemplate;
 if(id===activeRecipeTemplate){cancelRecipeReplacement();return;}
 if(recipeDraftExists()){
  pendingRecipeTemplate=id;$("recipe-replace-confirm").hidden=false;$("keep-recipe-draft").focus();return;
 }
 loadRecipeTemplate(id);
}
$("keep-recipe-draft").addEventListener("click",()=>{cancelRecipeReplacement();$("recipe-template").focus();status("Current recipe kept.");});
$("replace-recipe-draft").addEventListener("click",()=>{if(pendingRecipeTemplate!==null)loadRecipeTemplate(pendingRecipeTemplate);});
$("ingredient").addEventListener("change",ingredientUnits);
$("food-unit").addEventListener("change",()=>{if(selected){$("food-amount").value=defaultAmount(selected,$("food-unit").value);amountHint(selected,"food");}});
$("ingredient-unit").addEventListener("change",()=>{const f=catalog.find(x=>x.id===$("ingredient").value);if(f){$("ingredient-amount").value=defaultAmount(f,$("ingredient-unit").value);amountHint(f,"ingredient");}});
$("add-ingredient").addEventListener("click",()=>safe(async()=>{const f=catalog.find(x=>x.id===$("ingredient").value);if(!f||ingredients.length>=200)throw Error("ingredient");const qty=number("ingredient-amount"),unit=$("ingredient-unit").value;ingredients.push(f.basis?scaleServing(f,qty,unit):scaleFood(f,qty,unit));renderIngredients();status("Ingredient added.");}));
$("add-ingredient-note").addEventListener("click",()=>safe(async()=>{if(ingredients.length>=200)throw Error("ingredient limit");ingredients.push(note($("ingredient-note").value));$("ingredient-note").value="";renderIngredients();status("Ingredient note added. Its nutrition is unknown.");}));
$("recipe-template").addEventListener("change",()=>requestRecipeTemplate($("recipe-template").value));
function renderFoodHistory(){
 const root=$("food-history");root.replaceChildren();
 const now=new Date(),today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");
 const end=$("date").value;
 if(!end||end>today){root.append(create("p","Choose today or an earlier date to see your history.","muted"));return;}
 try{
  const days=Number($("history-range").value),result=history(state,end,today,days),overview=periodOverview(result);
  root.append(create("p",result.start+" to "+result.end),create("p","Days with food entries: "+overview.loggedDays+" of "+overview.days),create("p","Food entries: "+overview.entryCount),create("p","Days marked done: "+overview.confirmedDays+" of "+overview.loggedDays+" logged days"));
  if(!overview.loggedDays){root.append(create("p","No food entries in this period. Log a meal whenever you're ready.","muted"));return;}
  if(overview.metrics){
   const overviewBox=create("div",undefined,"entry");
   overviewBox.append(create("h3","Average logged amounts"),create("p","Includes only days with all logged values available for that nutrient. Not an estimate of your entire food intake.","muted"));
   for(const [key,label,unit] of fields){
    const m=overview.metrics[key];
    overviewBox.append(create("p",label+": "+(m.average===null?"Not available":Number(m.average.toFixed(1))+" "+unit)+" ("+m.days+" of "+overview.loggedDays+" logged days with known values)"));
   }
   if(overview.confirmedMetrics){
    const confirmedBox=create("details");confirmedBox.append(create("summary","Averages for days marked done"),create("p","Only days you marked done, with known values for the nutrient. Not a measure of adequate intake.","muted"));
    for(const [key,label,unit] of fields){const m=overview.confirmedMetrics[key];confirmedBox.append(create("p",label+": "+(m.average===null?"Not available":Number(m.average.toFixed(1))+" "+unit)+" ("+m.days+" of "+overview.confirmedDays+" days marked done with known values)"));}
    overviewBox.append(confirmedBox);
   }
   root.append(overviewBox);
  }
  const detail=create("details");detail.id="history-day-details";detail.open=days===7;
  detail.append(create("summary","Daily details"));
  for(const row of result.rows){const section=create("div",undefined,"entry");section.append(create("h3",row.date),create("p",row.entryCount?row.entryCount+" food "+(row.entryCount===1?"entry":"entries"):"No entries","muted"));if(row.entryCount)section.append(create("p",row.confirmed?"Day marked done":"Day not marked done","muted"));if(row.summary)section.append(showTotals(row.summary));detail.append(section);}
  root.append(detail);
 }catch{root.append(create("p","Couldn't show this history. Choose another date and try again.","muted"));}
}
function recipeEstimate(){
 const output=$("recipe-estimate");output.replaceChildren();
 if(!state.showNumbers)return;
 try{
  const name=$("recipe-name").value.trim()||"Recipe";
  const y=number("recipe-yield"),e=number("recipe-eaten");
  const whole=recipe(ingredients,y,y,name),portion=recipe(ingredients,y,e,name);
  const estimates=[["Whole recipe",whole]];if(y>=1)estimates.push(["One serving",recipe(ingredients,y,1,name)]);estimates.push(["Your portion",portion]);
  for(const [label,item] of estimates){
   const section=create("div",undefined,"entry");section.append(create("h3",label),showTotals(summarize([item])));output.append(section);
  }
 }catch{output.append(create("p","Add ingredients and enter the number of servings to see an estimate.","muted"));}
}
function renderLibrary(){
 const foods=$("custom-library"),saved=$("recipe-library");foods.replaceChildren();saved.replaceChildren();
 const custom=catalog.filter(f=>f.source.kind==="user-estimate");
 if(!custom.length)foods.append(create("p","No saved custom foods yet.","muted"));
 if(!recipes.length)saved.append(create("p","No saved recipes yet.","muted"));
 for(const f of custom){
  const row=create("div",undefined,"entry"),use=button("Log this food",()=>{if(editing!==null){status("Save or cancel your current edit before logging another food.");$("cancel-edit").focus();return;}$("mode").value="search";setMode();choose(f);$("meal").focus();}),remove=button("Remove saved food",()=>safe(async()=>{
    const index=catalog.findIndex(x=>x.id===f.id);if(index<0)throw Error("missing food");
    await saveLibrary(customFoods().filter(x=>x.id!==f.id),recipes);catalog.splice(index,1);favorite.delete(favoriteKey(f));
    if(selected?.id===f.id){selected=null;$("chosen").textContent="Choose a food to see its serving.";$("food-amount").value="";}
    refreshIngredients();search();renderLibrary();status("Saved food removed. Your logged foods and saved recipes are unchanged.");
  }));
  use.setAttribute("aria-label","Log this food: "+f.name);remove.setAttribute("aria-label","Remove saved food: "+f.name);
  row.append(create("p",f.name),create("p",f.basis?f.basis.label:f.basisGrams+" g","muted"),use,remove);foods.append(row);
 }
 for(const r of recipes){
  const row=create("div",undefined,"entry"),use=button("Use recipe",()=>{if(editing!==null){status("Save or cancel your current edit before using another recipe.");$("cancel-edit").focus();return;}$("mode").value="recipe";setMode();requestRecipeTemplate(r.id);}),remove=button("Remove saved recipe",()=>safe(async()=>{
   const index=recipes.findIndex(x=>x.id===r.id);if(index<0)throw Error("missing recipe");await saveLibrary(customFoods(),recipes.filter(x=>x.id!==r.id));recipes.splice(index,1);refreshRecipes();renderLibrary();status("Saved recipe removed. Your logged foods are unchanged.");
  }));
  use.setAttribute("aria-label","Use recipe: "+r.name);remove.setAttribute("aria-label","Remove saved recipe: "+r.name);row.append(create("p",r.name),create("p",r.yieldServings+" servings","muted"),use,remove);saved.append(row);
 }
}
for(const id of ["recipe-name","recipe-yield","recipe-eaten"])$(id).addEventListener("input",recipeEstimate);
refreshIngredients();refreshRecipes();renderIngredients();setMode();search();render();
if(location.hash==="#food-history-section")$("food-history-section").open=true;
