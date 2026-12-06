// First independent purpose gates. Inventory coverage is separate from verified browser behavior.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { INQUIRY_URL, classifyInquiry } from './coaching-inquiry-contract.mjs';
const read=p=>fs.readFileSync(p,'utf8');
const inventory=JSON.parse(read('config/bfit-journeys.json'));
for(const r of inventory.resources) for(const j of r.journeys){
 assert.ok(j.contract?.inputPolicy&&j.contract?.writes&&j.contract?.exit,r.id+'/'+j.id+' missing purpose policy');
 assert.ok(j.forbidden.length,r.id+'/'+j.id+' missing negative expectation');
 assert.ok(j.acceptance?.inputs&&j.acceptance?.stateBoundary&&j.acceptance?.expected&&j.acceptance?.negative&&Array.isArray(j.acceptance.existingEvidence),r.id+'/'+j.id+' missing resource-specific acceptance');
 assert.ok(j.visualContract?.intendedEntry&&j.visualContract?.expectedExit&&j.visualContract?.review,r.id+'/'+j.id+' missing visual-purpose contract');
}
assert.ok(inventory.visualGroups.groups.length>0,'No contextual visual groups');
const conditioning=read('guides/conditioning/index.html');
assert.match(conditioning,/<div class="actions"><a class="primary" href="#chapter-1">Read the first lesson<\/a><a class="secondary" href="#learn">See all lessons/);
const catalog=JSON.parse(read('exercise-library/catalog.json')).entries;
assert.equal(catalog.find(x=>x.id==='BFIT-00150')?.name,'Sit-to-Stand');
for(const path of ['guides/conditioning/index.html','guides/build-your-conditioning/index.html']){
 const html=read(path);
 assert.match(html,/href="\.\.\/\.\.\/exercise-library\/#BFIT-00150"[^>]*>Chair stand in the Exercise Library/);
 assert.doesNotMatch(html,/Chair stand in Build Your Glutes/);
}
const coaching=read('coaching/index.html');
const links=[...coaching.matchAll(/href=["'](https:\/\/(?:forms\.gle\/[^"']+|docs\.google\.com\/forms\/[^"']+))["']/g)].map(m=>m[1]);
assert.ok(links.length>0);
assert.ok(links.every(x=>x===INQUIRY_URL),'Coaching CTA differs from approved inquiry contract');
assert.ok(!read('scripts/public-links.mjs').includes('f11PGA7PCUKaxrgq9'),'Public probe targets retired form');
const google='https://docs.google.com/forms/d/e/example/viewform';
assert.equal(classifyInquiry({finalUrl:google,status:200,text:'This form is no longer accepting responses.'}),'blocked');
assert.equal(classifyInquiry({finalUrl:google.replace('viewform','closedform'),status:200}),'blocked');
assert.equal(classifyInquiry({finalUrl:google,status:200,premiumVisible:true,eliteVisible:true,signInObstacle:false}),'open');
assert.equal(classifyInquiry({finalUrl:google,status:403,text:'Access denied'}),'review');
assert.equal(classifyInquiry({finalUrl:'https://accounts.google.com/signin',status:200,text:'Sign in'}),'review');
assert.equal(classifyInquiry({finalUrl:'https://example.org/',text:'This form is no longer accepting responses.'}),'review');
console.log('PASS targeted purpose contract shape, exact movement links, inquiry consistency and closure classification. Full resource-specific acceptance is pending.');
