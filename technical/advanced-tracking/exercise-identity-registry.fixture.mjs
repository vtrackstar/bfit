// Isolated exercise identity registry. Display names and comparison protocols are not identity.
// The existing workout engine is not rewired here; explicit integration/migration is required.
const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,62}$/.test(x);
const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
const copy=x=>JSON.parse(JSON.stringify(x));
const canon=x=>Array.isArray(x)?x.map(canon):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])])):x;
const equal=(a,b)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));
const label=x=>typeof x==="string"&&x.trim()===x&&x.length>0&&x.length<=100&&!/[\u0000-\u001f\u007f]/.test(x);
const normalize=x=>x.normalize("NFKC").toLowerCase().replace(/\s+/g," ").trim();
const kinds=["strength","sprint","endurance","jump","plyometric","mobility","isometric","throw","skill","circuit","agility","other"];
const keys={create:["name","kind"],rename:["exerciseId","name"],alias:["exerciseId","name"],retire:["exerciseId"],"bind-reviewed-protocol":["exerciseId","legacyProtocol","legacyExercise","kind","confirmed"]};
export function createRegistry(scope){
 if(!exact(scope,["tenant","subject","epoch"])||!id(scope.tenant)||!id(scope.subject)||scope.epoch!==1)throw Error("fixture scope");
 let version=0,serial=0;
 const entries=[],bindings=[],receipts=[];
 const deny=reason=>({status:"review",reason});
 function apply(c){
  if(!c||!Object.hasOwn(keys,c.type)||!exact(c,["id","epoch","expectedVersion","type",...keys[c.type]])||!id(c.id)||c.epoch!==scope.epoch||!Number.isSafeInteger(c.expectedVersion))return deny("command shape");
  const old=receipts.find(r=>r.command.id===c.id);
  if(old)return equal(old.command,c)?{status:"replayed",version:old.version,exerciseId:old.exerciseId}:deny("identity reused");
  if(c.expectedVersion!==version||version>=1000)return deny("stale version or capacity");
  let target=entries.find(e=>e.id===c.exerciseId);
  if(c.type==="create"){
   if(!label(c.name)||!kinds.includes(c.kind)||entries.length>=250)return deny("exercise fields");
   target={id:"fixture-exercise-"+(++serial),kind:c.kind,name:c.name,aliases:[],retired:false};
   entries.push(target);
  }else{
   if(!target||target.retired)return deny("exercise not active");
   if(c.type==="rename"){
    if(!label(c.name)||normalize(c.name)===normalize(target.name)||target.aliases.length>=20)return deny("name review");
    if(!target.aliases.some(a=>normalize(a)===normalize(target.name)))target.aliases.push(target.name);
    target.aliases=target.aliases.filter(a=>normalize(a)!==normalize(c.name));target.name=c.name;
   }else if(c.type==="alias"){
    if(!label(c.name)||normalize(c.name)===normalize(target.name)||target.aliases.some(a=>normalize(a)===normalize(c.name))||target.aliases.length>=20)return deny("alias review");
    target.aliases.push(c.name);
   }else if(c.type==="retire")target.retired=true;
   else if(c.type==="bind-reviewed-protocol"){
    if(c.confirmed!==true||!id(c.legacyProtocol)||!id(c.legacyExercise)||c.kind!==target.kind||bindings.some(b=>b.legacyProtocol===c.legacyProtocol)||bindings.length>=1000)return deny("explicit unique reviewed mapping required");
    bindings.push({legacyProtocol:c.legacyProtocol,legacyExercise:c.legacyExercise,kind:c.kind,exerciseId:target.id});
   }
  }
  version++;receipts.push({command:copy(c),version,exerciseId:target.id});
  return {status:"applied",version,exerciseId:target.id};
 }
 const view=()=>copy({status:"fixture-registry",scope,version,entries,bindings});
 function search(query){
  if(!label(query))return [];
  const q=normalize(query);return copy(entries.filter(e=>!e.retired&&[e.name,...e.aliases].some(a=>normalize(a)===q)));
 }
 function resolve(protocol){return copy(bindings.find(b=>b.legacyProtocol===protocol)??null);}
 return {apply,view,search,resolve};
}
export function replayRegistry(scope,history){
 if(!Array.isArray(history)||history.length>1000)throw Error("history");
 const r=createRegistry(scope);for(const c of history)if(r.apply(c).status!=="applied")throw Error("invalid history");return r;
}
export function runSyntheticTests(){
 const scope={tenant:"fixture-team",subject:"fixture-owner",epoch:1},r=createRegistry(scope),history=[];let n=0,serial=0;
 const ok=x=>{if(!x)throw Error("registry "+n);n++;};
 const c=(type,fields)=>({id:"fixture-registry-event-"+(++serial),epoch:1,expectedVersion:history.length,type,...fields});
 const add=(type,fields)=>{const a=c(type,fields),v=r.apply(a);ok(v.status==="applied");history.push(a);return v.exerciseId;};
 const reject=(type,fields)=>ok(r.apply(c(type,fields)).status==="review");
 const a=add("create",{name:"Back squat",kind:"strength"}),b=add("create",{name:"Back squat",kind:"strength"});
 ok(a!==b&&r.search("back squat").length===2);
 add("rename",{exerciseId:a,name:"High-bar squat"});ok(r.search("High-bar squat")[0].id===a);
 ok(r.search("Back squat").length===2);add("alias",{exerciseId:a,name:"High bar"});
 reject("alias",{exerciseId:a,name:"high bar"});
 reject("bind-reviewed-protocol",{exerciseId:a,legacyProtocol:"fixture-protocol-1",legacyExercise:"fixture-squat",kind:"strength",confirmed:false});
 add("bind-reviewed-protocol",{exerciseId:a,legacyProtocol:"fixture-protocol-1",legacyExercise:"fixture-squat",kind:"strength",confirmed:true});
 reject("bind-reviewed-protocol",{exerciseId:b,legacyProtocol:"fixture-protocol-1",legacyExercise:"fixture-squat",kind:"strength",confirmed:true});
 reject("bind-reviewed-protocol",{exerciseId:b,legacyProtocol:"fixture-protocol-2",legacyExercise:"fixture-squat",kind:"jump",confirmed:true});
 add("bind-reviewed-protocol",{exerciseId:b,legacyProtocol:"fixture-protocol-2",legacyExercise:"fixture-squat",kind:"strength",confirmed:true});
 ok(r.resolve("fixture-protocol-1").exerciseId===a&&r.resolve("fixture-protocol-2").exerciseId===b);
 add("retire",{exerciseId:a});ok(r.resolve("fixture-protocol-1").exerciseId===a&&r.search("High bar").length===0);
 reject("rename",{exerciseId:a,name:"Changed"});
 ok(r.search("Back squat").length===1&&r.search("Back squat")[0].id===b);
 ok(r.apply(history[0]).status==="replayed");ok(r.apply({...history[0],name:"Different"}).status==="review");
 ok(r.apply({...c("create",{name:"New",kind:"strength"}),expectedVersion:0}).status==="review");
 ok(JSON.stringify(r.view())===JSON.stringify(replayRegistry(scope,history).view()));
 const other=createRegistry({...scope,subject:"fixture-other"});ok(other.resolve("fixture-protocol-1")===null&&other.search("Back squat").length===0);
 const v=r.view();v.entries[0].name="Injected";ok(r.view().entries[0].name==="High-bar squat");
 let invalid=false;try{replayRegistry(scope,[...history,history[0]]);}catch{invalid=true;}ok(invalid);
 return n;
}
