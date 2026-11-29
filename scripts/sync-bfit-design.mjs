import fs from 'node:fs';
const css=fs.readFileSync('assets/bfit-design.css','utf8');
const pages=JSON.parse(fs.readFileSync('assets/bfit-design-manifest.json','utf8'));
const start='<!-- BFIT DESIGN SNAPSHOT START -->',end='<!-- BFIT DESIGN SNAPSHOT END -->';
const snapshot=start+'\n<style id="bfit-design-system">\n'+css+'</style>\n'+end+'\n';
for(const [p,[resource,surface]] of Object.entries(pages)){const html=fs.readFileSync(p,'utf8');const a=html.indexOf(start),b=html.indexOf(end);if(a<0||b<a)throw Error('Missing design snapshot: '+p);if(!html.includes('data-bfit-resource="'+resource+'"')||!html.includes('data-bfit-surface="'+surface+'"'))throw Error('Wrong design identity: '+p);const actual=html.slice(a,b+end.length+1);if(actual!==snapshot){if(process.argv.includes('--check'))throw Error('Stale design snapshot: '+p);fs.writeFileSync(p,html.slice(0,a)+snapshot+html.slice(b+end.length+1));}if(p!=='index.html'&&!/<a\b[^>]*class="[^"]*\bbfit-common-hub\b[^"]*"/i.test(html))throw Error('Missing common Hub link: '+p)}
console.log('PASS shared design snapshots and identities: '+Object.keys(pages).length+' pages');
