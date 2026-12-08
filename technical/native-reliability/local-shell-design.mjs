// Derive local-first shell presentation from the pinned website authority.
import assert from "node:assert/strict";
export const colorRoles=Object.freeze({"--bg":"--bfit-bg","--panel":"--bfit-card","--text":"--bfit-text","--muted":"--bfit-muted","--border":"--bfit-line","--accent":"--bfit-action"});
export function darkTokens(css){
 const matches=[...css.matchAll(/html\[data-bfit-surface="dark"\]\{([^}]+)\}/g)];
 assert.equal(matches.length,1,"Exactly one canonical dark surface");
 const pairs=[...matches[0][1].matchAll(/(--[\w-]+):([^;]+)/g)].map(m=>[m[1],m[2].trim().toLowerCase()]);
 assert.equal(new Set(pairs.map(p=>p[0])).size,pairs.length,"Duplicate design token");
 const tokens=Object.fromEntries(pairs);
 for(const key of [...Object.values(colorRoles),"--bfit-heading","--bfit-action-ink"])assert.match(tokens[key]??"",/^#[a-f0-9]{6}$/,key);
 return tokens;
}
export function alignShellColors(html,css){
 const tokens=darkTokens(css);
 const roots=[...html.matchAll(/:root\{([^}]+)\}/g)];assert.equal(roots.length,1,"Exactly one shell root");
 let next=roots[0][0];
 for(const [role,token] of Object.entries(colorRoles)){
  const pattern=new RegExp(role+':#[a-fA-F0-9]{6}(?=[;\\}])','g');
  assert.equal([...next.matchAll(pattern)].length,1,role);
  next=next.replace(pattern,role+":"+tokens[token]);
 }
 let out=html.replace(roots[0][0],next);
 for(const [before,after] of [["color:#c1e2fc","color:"+tokens["--bfit-heading"]],["color:#123c29","color:"+tokens["--bfit-action-ink"]]]){
  assert.equal(out.split(before).length,2,before);out=out.replace(before,after);
 }
 return out;
}
