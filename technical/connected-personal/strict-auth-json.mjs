// Bounded adaptation of historical strict JSON parser (79812ac1ddf7d7daccb9cd7116732886c6ab2da0).
// Reject duplicate keys including escaped aliases, malformed UTF-16 and nonfinite values.
const enc=new TextEncoder();
const need=v=>{if(!v)throw Error('invalid auth JSON');};
export function strictAuthJson(raw){
 // Bound encoded byte size before scanning provider or authentication payloads.
 need(typeof raw==="string"&&enc.encode(raw).length<=65536);
 let i=0;const ws=()=>{while(i<raw.length&&/[ \r\n\t]/.test(raw[i]))i++;};
 // Decode keys using JSON string semantics so escaped aliases cannot evade duplicate-key detection.
 function str(){
  need(raw[i]==='"');const start=i++;
  while(i<raw.length){const c=raw[i++];if(c==='"'){const s=JSON.parse(raw.slice(start,i));need(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(s));return s;}if(c==="\\"){need(i<raw.length);i++;}}
  throw Error("string");
 }
 function val(depth){
  // Bound recursive nesting independently of total byte size.
  need(depth<=48);ws();const c=raw[i];
  if(c==='"'){str();return;}
  if(c==="{"||c==="["){
   // Track duplicate keys separately for each object, not across unrelated nested objects.
   i++;ws();const close=c==="{"?"}":"]",seen=new Set();
   if(raw[i]===close){i++;return;}
   for(;;){
    if(c==="{"){ws();const k=str();need(!seen.has(k));seen.add(k);ws();need(raw[i++]===":");}
    val(depth+1);ws();if(raw[i]===close){i++;return;}need(raw[i++]===",");
   }
  }
  // Validate numeric syntax and finite representation before handing the complete document to JSON.parse.
  const m=/^(?:true|false|null|-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?)/.exec(raw.slice(i));
  need(m);i+=m[0].length;if(!["true","false","null"].includes(m[0]))need(Number.isFinite(Number(m[0])));
 }
 // Require complete input consumption; trailing non-whitespace is not accepted.
 val(0);ws();need(i===raw.length);return JSON.parse(raw);
}
