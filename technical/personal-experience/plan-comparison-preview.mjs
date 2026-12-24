// Build-time review only. Return strings and never write public site files.
import {readFileSync} from "node:fs";
import {PLUS_OFFER} from "./plus-membership.mjs";
const read=path=>readFileSync(new URL(path,import.meta.url),"utf8");
function before(html,anchor,addition){
 if(html.split(anchor).length!==2)throw Error("Comparison placement changed");
 return html.replace(anchor,()=>addition+anchor);
}
export function comparisonPreviews(){
 const app=read("./plan-comparison.review.html");
 const table=app.match(/<table>[\s\S]*?<\/table>/)?.[0];
 if(!table||!table.includes("$"+(PLUS_OFFER.priceCents/100).toFixed(2)+" every "+PLUS_OFFER.cycleDays+" days")||
    PLUS_OFFER.currency!=="USD"||/<(?:a|script|form|button)\b/i.test(table))throw Error("Comparison catalog held");
 const css=app.split("<style>")[1].split("</style>")[0];
 const style='<style>@scope (#personal-plans){'+css.slice(css.indexOf("table{"))+
 ':scope{display:block;max-width:52rem;margin:1.5rem auto;overflow-wrap:anywhere}summary{cursor:pointer;min-height:44px;padding:.75rem;font-weight:700}table{min-width:0}td,th{white-space:normal}}</style>';
 const notes=app.split("</table>")[1].split("<p><a")[0];
 const section='<details id="personal-plans"><summary>Compare BFIT Personal Free and Plus</summary>'+
 '<p>Free works without an account. This preview shows planned access. Registration and Plus purchases are unavailable. Prices are in US dollars.</p>'+table+notes+'</details>';
 const place=(path,anchor)=>before(before(read(path),"</head>",style),anchor,section);
 return {app,hub:place("../../app-guide/index.html",'<section id="install"'),storefront:place("../../build/index.html",'<section id="home-programs"')};
}
