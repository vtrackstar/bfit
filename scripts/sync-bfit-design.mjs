import fs from 'node:fs';
const css=fs.readFileSync('assets/bfit-design.css','utf8');
const pages=JSON.parse(fs.readFileSync('assets/bfit-design-manifest.json','utf8'));
const start='<!-- BFIT DESIGN SNAPSHOT START -->',end='<!-- BFIT DESIGN SNAPSHOT END -->';
const snapshot=start+'\n<style id="bfit-design-system">\n'+css+'</style>\n'+end+'\n';
for(const [p,[resource,surface]] of Object.entries(pages)){const html=fs.readFileSync(p,'utf8');const a=html.indexOf(start),b=html.indexOf(end);if(a<0||b<a)throw Error('Missing design snapshot: '+p);if(!html.includes('data-bfit-resource="'+resource+'"')||!html.includes('data-bfit-surface="'+surface+'"'))throw Error('Wrong design identity: '+p);const actual=html.slice(a,b+end.length+1);if(actual!==snapshot){if(process.argv.includes('--check'))throw Error('Stale design snapshot: '+p);fs.writeFileSync(p,html.slice(0,a)+snapshot+html.slice(b+end.length+1));}if(p!=='index.html'&&!/<a\b[^>]*class="[^"]*\bbfit-common-hub\b[^"]*"/i.test(html))throw Error('Missing common Hub link: '+p)}
console.log('PASS shared design snapshots and identities: '+Object.keys(pages).length+' pages');

const interaction=fs.readFileSync('assets/bfit-interaction.css','utf8');
const block='<style id="bfit-interaction-pass2">\n'+interaction+'</style>';
for(const p of Object.keys(pages)){const html=fs.readFileSync(p,'utf8');const matches=[...html.matchAll(/<style id="bfit-interaction-pass2">[\s\S]*?<\/style>/g)];if(matches.length!==1)throw Error('Expected exactly one pass 2 interaction snapshot: '+p);if(matches[0][0]!==block){if(process.argv.includes('--check'))throw Error('Stale interaction snapshot: '+p);fs.writeFileSync(p,html.replace(matches[0][0],()=>block));}}
console.log('PASS shared interaction snapshots: '+Object.keys(pages).length+' pages');

const visual=fs.readFileSync('assets/bfit-visual-navigation.css','utf8');
const visualBlock='<style id="bfit-visual-navigation">\n'+visual+'</style>';
for(const p of Object.keys(pages)){const html=fs.readFileSync(p,'utf8');const pattern=/<style id="bfit-visual-navigation">[\s\S]*?<\/style>/g;const matches=[...html.matchAll(pattern)];if(!matches.length){if(['index.html','guides/foundation/index.html','guides/athleticism/index.html','guides/gamer-fit/index.html','guides/50-plus/index.html','guides/50-plus/activities/index.html','guides/50-plus/plan/index.html','guides/50-plus/progress/index.html','milestones/first-push-up/index.html','milestones/first-pull-up/index.html'].includes(p))continue;throw Error('Missing required visual navigation snapshot: '+p);}if(matches.length!==1)throw Error('Duplicate visual navigation snapshot: '+p);if(matches[0][0]!==visualBlock){if(process.argv.includes('--check'))throw Error('Stale visual navigation snapshot: '+p);fs.writeFileSync(p,html.replace(pattern,()=>visualBlock));}}
console.log('PASS visual navigation snapshots');


const contents=fs.readFileSync('assets/bfit-contents.css','utf8');
const contentsBlock='<style id="bfit-contents-standard">'+contents+'</style>';
for(const p of Object.keys(pages)){
 const html=fs.readFileSync(p,'utf8');
 const pattern=/<style id="bfit-contents-standard">[\s\S]*?<\/style>/g;
 const matches=[...html.matchAll(pattern)];
 const usesContents=html.includes('data-bfit-contents="chapters"');
 if(!usesContents&&!matches.length)continue;
 if(!usesContents||matches.length!==1)throw Error('Incorrect contents registration: '+p);
 if(matches[0][0]!==contentsBlock){if(process.argv.includes('--check'))throw Error('Stale contents snapshot: '+p);fs.writeFileSync(p,html.replace(pattern,()=>contentsBlock));}
}
console.log('PASS shared chapter contents snapshots');

const journey=fs.readFileSync('assets/bfit-journey.css','utf8');
const journeyBlock='<style id="bfit-journey-standard">\n'+journey+'</style>';
const journeyPages=Object.keys(pages).filter(p=>fs.readFileSync(p,'utf8').includes('data-bfit-journey="v1"'));
for(const p of Object.keys(pages)){
 const html=fs.readFileSync(p,'utf8');
 const matches=[...html.matchAll(/<style id="bfit-journey-standard">[\s\S]*?<\/style>/g)];
 const enabled=journeyPages.includes(p);
 if(!enabled&&!matches.length)continue;
 if(!enabled||matches.length!==1)throw Error('Incorrect journey snapshot registration: '+p);
 if(matches[0][0]!==journeyBlock){if(process.argv.includes('--check'))throw Error('Stale journey snapshot: '+p);fs.writeFileSync(p,html.replace(matches[0][0],()=>journeyBlock));}
}
console.log('PASS scoped journey snapshots: '+journeyPages.length+' pages');

const focusCss=fs.readFileSync('assets/bfit-focused-workout.css','utf8');
const focusBlock='<style id="bfit-focused-workout-standard">\n'+focusCss+'</style>';
const focusPages=Object.keys(pages).filter(p=>fs.readFileSync(p,'utf8').includes('data-bfit-focus-guide="v1"'));
for(const p of Object.keys(pages)){
 const html=fs.readFileSync(p,'utf8');
 const matches=[...html.matchAll(/<style id="bfit-focused-workout-standard">[\s\S]*?<\/style>/g)];
 const enabled=focusPages.includes(p);
 if(!enabled&&!matches.length)continue;
 if(!enabled||matches.length!==1)throw Error('Incorrect focused workout snapshot registration: '+p);
 if(matches[0][0]!==focusBlock){if(process.argv.includes('--check'))throw Error('Stale focused workout snapshot: '+p);fs.writeFileSync(p,html.replace(matches[0][0],()=>focusBlock));}
}
console.log('PASS scoped focused workout snapshots: '+focusPages.length+' pages');
