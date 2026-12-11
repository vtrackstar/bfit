// Review-only guide evidence reconciliation; never writes public config or generated site.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {render,validate} from '../../scripts/sync-bfit-app-guide.mjs';
const out=process.argv[2];assert(out&&out.startsWith('/tmp/')||out&&out.startsWith('/home/runner/work/_temp/'),'review output must be outside repository');
const read=p=>readFileSync(p,'utf8'),sha=b=>createHash('sha256').update(b).digest('hex');
const prior=read('config/bfit-app-guide.json'),cfg=JSON.parse(prior),old=cfg.release.sourceFingerprint;
const current=execFileSync(process.execPath,['scripts/sync-bfit-app-guide.mjs','--fingerprint'],{encoding:'utf8'}).trim();
assert.notEqual(old,current,'publication guard expected to remain held');
const rev='7fe36f484d69d80e9bb168f6b43cf0d8987c1711',run='https://github.com/vtrackstar/bfit/actions/runs/';
assert.equal(cfg.release.accessMode,'browser-only');assert.equal(cfg.release.installVerification,null);assert.equal(cfg.features.find(f=>f.id==='offline').status,'hidden');
cfg.reviewedCandidate=cfg.release.approvedRevision=rev;
cfg.release.hostVerification=JSON.stringify({seal:'b2a083d0b52b1794d534d1e40021d163b26bf464d6e8736e0f13c435d20fa564',contract:'1fa04af9b52c17576ac01f82ffdbf6cfec07dd98db8d2452c5183321172aaad2',public:run+'48719619121 — 104 exact HTTPS asset/header/absent-route checks passed',beginner:run+'48719097807 — 49 layouts, all nine training family links at four widths after isolated fresh local admission; not human feedback',accessibility:'Reflow audit found no horizontal overflow; physical device, screen reader and human usability not verified.'});
cfg.release.browserVerification=run+'48228660758 — qualified Release 2 native and dashboard browser regressions, 27 program/browser combinations; '+run+'48719097807 — actual HTTPS navigation, not full workout completion on current host.';
cfg.release.privacyVerification='Browser-only guest records; earlier qualified native export/reload and current isolated navigation with zero remote mutation attempts. No cloud restoration or account integration in this beta. No general privacy guarantee.';
for(const f of cfg.features){
 if(f.id==='today'){f.help='From Home, select View today to review your next step.';f.evidence=run+'48719097807 — actual Home and Today navigation, fresh admission; '+run+'48228660758 — qualified Today dashboard.';}
 if(f.id==='train')f.evidence=run+'48719097807 — all nine training family links discovered at four widths; '+run+'48228660758 — qualified native journeys.';
 if(f.id==='progress'){f.help='From Home or More, select View my progress.';f.evidence=run+'48228660758 — qualified read-only progress dashboard and saved workout summaries; '+run+'48719097807 — actual Progress entry.';}
 if(f.id==='learn')f.evidence=run+'48719097807 — actual Learn navigation and educational links; no remote mutation attempts.';
 if(f.id==='records')f.evidence=run+'48228660758 — qualified native local records; '+run+'48719097807 — isolated explicit fresh admission, revision zero.';
}
assert.equal(cfg.release.sourceFingerprint,old);assert.throws(()=>validate(cfg,current),/App source changed/);
const page=render(cfg,...['assets/bfit-design.css','assets/bfit-interaction.css','assets/bfit-visual-navigation.css'].map(read));
assert.match(page,/From Home or More, select View my progress/);assert.doesNotMatch(page,/data-feature="offline"/);
assert.equal(read('config/bfit-app-guide.json'),prior);
mkdirSync(out,{recursive:true});writeFileSync(join(out,'proposed-config.review.json'),JSON.stringify(cfg,null,2)+'\n');writeFileSync(join(out,'app-guide.review.html'),page);
writeFileSync(join(out,'review.json'),JSON.stringify({scope:'Review only, existing release remains intact',sourceFingerprintRetained:old,currentFingerprint:current,publicationGuard:'HOLD',featureAvailabilityUnchanged:true,actualHostReadback:run+'48719619121',proposedConfigSHA256:sha(JSON.stringify(cfg,null,2)+'\n'),publicWrites:false,releaseAdmission:false},null,2)+'\n');
console.log('BFIT_RELEASE2_GUIDE_REVIEW_PASS; stale-source guard retained; review-only files; no feature activation');
