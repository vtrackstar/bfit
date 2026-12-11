// Private QA candidate. No network, database, runtime privileges or signer.
// Preserve stored v1 bytes. New numeric tokens use a deliberately bounded
// decimal subset; unsupported numbers fail closed rather than changing hashes.
const LIMIT=4194304, COMMAND_LIMIT=1048576;
const bytes=s=>new TextEncoder().encode(s).length;
export const sha=async s=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,"0")).join("");
const fail=()=>{throw Error("unsupported mixed codec");};
const ID=/^fixture-[a-z0-9-]{1,80}$/;
const KEYS=new Set(["bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1","bfit-glutes-v1","bfit-mobility-draft-v1","bfit.conditioning.public.v1","bfit-50plus-v1","bfit-weekend-warrior-v1"]);
function stringToken(s){
 // Python ensure_ascii=False rejects isolated UTF-16 surrogates when encoding.
 for(let i=0;i<s.length;i++){
  const c=s.charCodeAt(i);
  if(c>=0xd800&&c<=0xdbff){const n=s.charCodeAt(++i);if(!(n>=0xdc00&&n<=0xdfff))fail();}
  else if(c>=0xdc00&&c<=0xdfff)fail();
 }
 return JSON.stringify(s);
}
function numberToken(raw){
 const n=Number(raw);
 if(!Number.isFinite(n)||Object.is(n,-0)||Math.abs(n)>Number.MAX_SAFE_INTEGER)fail();
 if(!/[.eE]/.test(raw)){
  if(!Number.isSafeInteger(n)||String(n)!==raw)fail();
  return raw;
 }
 // Restricted exactly testable decimal domain (up to 12 significant digits,
 // exponent -12..15). No arbitrary IEEE shortest-roundtrip equivalence claim.
 const shortest=n.toString(),parts=shortest.toLowerCase().split("e"),mant=parts[0],exp=parts.length===2?Number(parts[1]):0;
 const neg=mant.startsWith("-"),abs=neg?mant.slice(1):mant;
 const dot=abs.indexOf("."),before=dot<0?abs.length:dot;
 let digits=abs.replace(".",""),position=before+exp;
 while(digits.length>1&&digits[0]==="0"){digits=digits.slice(1);position--;}
 while(digits.length>1&&digits.endsWith("0"))digits=digits.slice(0,-1);
 if(n===0)return "0.0";
 const e=position-1;
 if(digits.length>12||e< -12||e>15)fail();
 const prefix=neg?"-":"";
 if(e< -4||e>=16)return prefix+digits[0]+(digits.length>1?"."+digits.slice(1):"")+"e"+(e<0?"-":"+")+String(Math.abs(e)).padStart(2,"0");
 if(position<=0)return prefix+"0."+"0".repeat(-position)+digits;
 if(position>=digits.length)return prefix+digits+"0".repeat(position-digits.length)+".0";
 return prefix+digits.slice(0,position)+"."+digits.slice(position);
}
// Ordered AST rather than JS object enumeration: integer-like property
// names, duplicate keys, and previous float lexemes cannot silently change.
export function parse(raw,{stored=true,limit=LIMIT}={}){
 if(typeof raw!=="string"||bytes(raw)>limit)fail();
 let p=0,nodes=0;
 const numberPattern=/-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/y;
 function ws(){while(p<raw.length&&/[ \r\n\t]/.test(raw[p]))p++;}
 function str(){
  const a=p++;while(p<raw.length){const c=raw[p++];if(c==="\\"){p++;continue;}if(c==='"'){const v=JSON.parse(raw.slice(a,p));return {t:"s",v};}}
  fail();
 }
 function value(depth=0){
  if(depth>64||++nodes>200000)fail();ws();const c=raw[p];
  if(c==='"')return str();
  if(c==="{"){
   p++;ws();const v=[],seen=new Set();
   if(raw[p]==="}"){p++;return {t:"o",v};}
   for(;;){ws();if(raw[p]!=='"')fail();const k=str().v;if(seen.has(k))fail();seen.add(k);ws();if(raw[p++]!==":")fail();v.push([k,value(depth+1)]);ws();const q=raw[p++];if(q==="}")break;if(q!==",")fail();}
   return {t:"o",v};
  }
  if(c==="["){
   p++;ws();const v=[];if(raw[p]==="]"){p++;return {t:"a",v};}
   for(;;){v.push(value(depth+1));ws();const q=raw[p++];if(q==="]")break;if(q!==",")fail();}
   return {t:"a",v};
  }
  for(const k of ["true","false","null"])if(raw.startsWith(k,p)){p+=k.length;return {t:"lit",v:k};}
  numberPattern.lastIndex=p;const m=numberPattern.exec(raw);
  if(!m)fail();p+=m[0].length;return {t:"n",v:numberToken(m[0])};
 }
 const tree=value();ws();if(p!==raw.length)fail();
 if(stored&&render(tree)!==raw)fail();return tree;
}
export function render(n){
 switch(n.t){
  case "s":return stringToken(n.v);
  case "n":case "lit":return n.v;
  case "a":return "["+n.v.map(render).join(",")+"]";
  case "o":return "{"+n.v.map(([k,v])=>stringToken(k)+":"+render(v)).join(",")+"}";
  default:fail();
 }
}
export const field=(n,k)=>n.t==="o"?n.v.find(x=>x[0]===k)?.[1]:undefined;
export const shape=(n,keys)=>n?.t==="o"&&n.v.length===keys.length&&keys.every(k=>field(n,k));
const string=n=>n?.t==="s"?n.v:fail();
const nat=n=>n?.t==="n"&&/^(0|[1-9][0-9]*)$/.test(n.v)&&Number.isSafeInteger(Number(n.v))?Number(n.v):fail();
const arr=n=>n?.t==="a"?n.v:fail();
export function validateState(s){
 if(!shape(s,["format","scope","generation","revision","native","advanced"])||nat(field(s,"format"))!==1)fail();
 const scope=field(s,"scope");
 if(!shape(scope,["tenant","subject","epoch"])||!ID.test(string(field(scope,"tenant")))||!ID.test(string(field(scope,"subject")))||nat(field(scope,"epoch"))!==1)fail();
 nat(field(s,"generation"));const rev=nat(field(s,"revision")),native=arr(field(s,"native")),advanced=arr(field(s,"advanced"));
 if(native.length>9||advanced.length>1000||rev<advanced.length)fail();
 let prev="";
 for(const pair of native){const p=arr(pair);if(p.length!==2)fail();const k=string(p[0]),raw=string(p[1]);if(!KEYS.has(k)||k<=prev||bytes(raw)>8000000)fail();prev=k;const x=JSON.parse(raw);if(!x||typeof x!=="object"||Array.isArray(x)&&k!=="bfit-mobility-draft-v1")fail();}
 const ids=new Set();
 for(let i=0;i<advanced.length;i++){
  const c=advanced[i],id=string(field(c,"id"));
  if(!ID.test(id)||ids.has(id)||nat(field(c,"epoch"))!==1||nat(field(c,"expectedVersion"))!==i)fail();ids.add(id);
 }
 return s;
}
export async function encodeCandidate({stateRaw,commandsRaw}){
 const state=validateState(parse(stateRaw)),cmd=parse(commandsRaw,{stored:false,limit:COMMAND_LIMIT});
 const commands=arr(cmd),history=arr(field(state,"advanced")),revision=nat(field(state,"revision"))+commands.length;
 if(commands.length<1||commands.length>100||history.length+commands.length>1000||!Number.isSafeInteger(revision))fail();
 const next={t:"o",v:state.v.map(([k,v])=>[k,k==="revision"?{t:"n",v:String(revision)}:k==="advanced"?{t:"a",v:[...history,...commands]}:v])};
 validateState(next);const raw=render(next);if(bytes(raw)>LIMIT)fail();
 return {stateRaw:raw,digest:await sha(raw),commandDigest:await sha(commandsRaw)};
}
