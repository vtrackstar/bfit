// Classify only a canonical public-site navigation overlay as website-only.
// Fail closed for any app integration source, library content or unrecognized change.
// This does not qualify an app release: exact inventory checks remain in its preflight.
import {execFileSync} from 'node:child_process';
import {appendFileSync,readFileSync} from 'node:fs';
import {renderHubNavigation} from './sync-bfit-hub-navigation.mjs';
const base=process.env.BASE_SHA,head=process.env.HEAD_SHA;
if(!/^[a-f0-9]{40}$/.test(base||'')||!/^[a-f0-9]{40}$/.test(head||''))throw Error('Exact PR revisions required');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:16*1024*1024});
const changes=git('diff','--name-only',base,head).trim().split('\n');
const library='exercise-library/index.html';
// Only this workflow's known app-owned inputs are eligible for the app-specific gate.
// Any future changes under exercise-library, app or integration directories are conservative.
const appInputs=changes.filter(p=>p!==library&&(/^(exercise-library\/|app\/|technical\/combined-qualification\/|\.github\/bfit-private-app\/)/.test(p)||/^scripts\/(?:check-exercise-library-app-package\.py|build-exercise-library-app-candidate\.mjs|exercise-library-app-browser-test\.mjs)$/.test(p)||p==='shared/guide-navigation.js'));
const before=git('show',base+':'+library);
const after=git('show',head+':'+library);
function nonNav(html){
 return html.replace(/<style id="bfit-ecosystem-navigation">[\s\S]*?<\/style>/,'')
  .replace(/<!-- BFIT ECOSYSTEM NAV START -->[\s\S]*?<!-- BFIT ECOSYSTEM NAV END -->/,'')
  .replace(' data-bfit-ecosystem-page="library"','');
}
const navOnly=changes.includes(library)&&appInputs.length===0&&nonNav(before)===nonNav(after)&&renderHubNavigation(after,library)===after;
const required=!navOnly;
console.log(JSON.stringify({base,head,appInputs,canonicalPublicNavigationOnly:navOnly,appPreflightRequired:required,appReleaseQualified:false}));
if(process.env.GITHUB_OUTPUT)appendFileSync(process.env.GITHUB_OUTPUT,'app_preflight='+required+'\n');
if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,required?'App integration qualification required; historical integrity gate unchanged.\n':'Public navigation-only overlay verified byte-for-byte outside generated chrome. Website browser checks apply; no app release qualified or authorized.\n');
