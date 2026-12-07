#!/usr/bin/env python3
"""Advisory read-only review. Never builds, deploys, deletes or runs tests."""
import argparse
from collections import defaultdict, deque
from pathlib import Path
import json
import re
from repository_inventory import compare

WORKFLOWS={'site-smoke-tests','coaching-regression','conditioning-production','mobility-development','paid-program-dry-run','pistol-preview','technical-backend','technical-foundation','understanding-macros-check','education-release-boundary','guide-navigation','seo-release','visual-teaching-probes','web-5k-safeguards'}
ADDITIONAL={'offline-pilot-reconciliation','paid-tracker-reconciliation'}
PROTECTED_ROOTS={'.nojekyll','404.html','index.html','sitemap.xml','social.png','robots.txt'}

def initial_deployment_group(path):
    if path in PROTECTED_ROOTS or re.fullmatch(r'google[^/]+\.html',path): return 'preserve-candidate'
    if path.startswith(('.github/','scripts/','tests/','technical/')): return 'development-review'
    if path.startswith('docs/'): return 'docs-preview-review'
    if path.endswith('.md'): return 'historical-or-documentation-review'
    if path.startswith('milestones/') and path.endswith(('.json','.cjs')): return 'milestone-evidence-or-engine-review'
    if path.startswith('config/'): return 'configuration-review'
    if path.startswith('guides/') and path.endswith('.test.cjs'): return 'guide-test-review'
    if path.startswith('build/'): return 'build-preview-review'
    if path.startswith(('assets/','coaching/','exercise-library/','guides/','milestones/','policies/','resources/','services/','shared/','start/')): return 'preserve-candidate'
    return 'unclassified-review'

def reverse_closure(paths,*snapshots):
    incoming=defaultdict(set)
    for s in snapshots:
        for edge in s.get('static_edges',[]):
            if edge.get('target') and edge.get('source'): incoming[edge['target']].add(edge['source'])
    seen=set(paths); q=deque(sorted(seen))
    while q:
        for consumer in sorted(incoming[q.popleft()]):
            if consumer not in seen: seen.add(consumer); q.append(consumer)
    return seen

def deployment_review(snapshot):
    files={f['path']:f for f in snapshot['files']}; groups=defaultdict(lambda:{'files':0,'bytes':0})
    initial={p:initial_deployment_group(p) for p in files}
    preserve={p for p,g in initial.items() if g=='preserve-candidate'}
    outgoing=defaultdict(set)
    for e in snapshot.get('static_edges',[]):
        if e.get('source') and e.get('target'): outgoing[e['source']].add(e['target'])
    closure=set(preserve); q=deque(sorted(preserve))
    while q:
        for target in sorted(outgoing[q.popleft()]):
            if target not in closure: closure.add(target); q.append(target)
    for p,g in initial.items():
        groups[g]['files']+=1; groups[g]['bytes']+=files[p]['bytes']
    return {'commit':snapshot['commit'],'groups':dict(groups),'preserve_candidates':sorted(preserve),'promoted_by_static_closure':sorted((closure&files.keys())-preserve),'unresolved_static_targets':sorted(closure-files.keys()),'remaining_review_paths':sorted(files.keys()-closure),'exclusion_approved':False,'blockers':['Actual deployed archive and historic URLs need comparison.','Static graph is incomplete: dynamic routes, downloads, generators, app caches, provider links require reconciliation.','No path is approved for exclusion, relocation or deletion.']}

def classify_path(p):
    t={'site-smoke-tests'}; flags=set(); known=False
    if p.startswith(('shared/','assets/','exercise-library/')):
        t |= WORKFLOWS | ADDITIONAL; flags.add('shared-contract-review'); known=True
    if p.startswith(('guides/','milestones/')):
        t |= {'offline-pilot-reconciliation','guide-navigation','visual-teaching-probes','education-release-boundary'}; flags.add('saved-progress-and-legacy-routes'); known=True
    if p.startswith(('guides/conditioning/','guides/build-your-conditioning/','guides/mobility/','guides/build-your-mobility/')):
        t |= {'conditioning-production','mobility-development'}
    if p.startswith('guides/gamer-fit/'): t.add('mobility-development')
    if p.startswith('milestones/first-5k/'): t.add('web-5k-safeguards')
    if p.startswith('milestones/first-pistol-squat/'): t.add('pistol-preview')
    if p.startswith('guides/understanding-macros/'): t.add('understanding-macros-check')
    if p in {'index.html','start/index.html'} or p.startswith(('coaching/','policies/','services/','build/','config/')):
        t |= {'paid-program-dry-run','coaching-regression','technical-foundation','technical-backend','offline-pilot-reconciliation','paid-tracker-reconciliation','seo-release','guide-navigation','education-release-boundary'}; flags.add('commercial-catalog-and-journey-review'); known=True
    if p.startswith('technical/'):
        t |= {'technical-foundation','technical-backend'}; known=True
        if p.startswith('technical/offline/'): t.add('offline-pilot-reconciliation')
        if p.startswith('technical/scaling/'): t |= {'paid-tracker-reconciliation','paid-program-dry-run'}
        flags.add('synthetic-only-unless-separately-authorized')
    if p.startswith(('.github/','scripts/','tests/')) or p.endswith('.md') or p.startswith('docs/'):
        t |= WORKFLOWS | ADDITIONAL; flags.add('standards-tooling-or-trigger-review'); known=True
    if not known:
        t |= WORKFLOWS | ADDITIONAL; flags.add('unclassified-change-full-review')
    return t,flags

def selection(old,new,active=None):
    d=compare(old,new); changed=set(d['added']+d['removed']+d['changed'])
    impacted=reverse_closure(changed,old,new); tests=set(); flags=set(); reasons=defaultdict(list)
    for p in sorted(impacted):
        ts,fs=classify_path(p); tests.update(ts); flags.update(fs)
        for t in ts: reasons[t].append(p)
    # Newly added workflows cannot silently disappear from advisory planning.
    discovered={Path(f['path']).stem for s in (old,new) for f in s['files'] if f['path'].startswith('.github/workflows/') and f['path'].endswith(('.yml','.yaml'))}
    unknown=discovered-WORKFLOWS
    if changed and unknown:
        tests.update(unknown); flags.add('new-or-unmapped-workflow-review')
        for t in unknown: reasons[t]=['workflow inventory requires applicability review']
    active=active or {}
    overlaps={name:sorted(impacted & set(paths)) for name,paths in active.items() if impacted & set(paths)}
    if overlaps: flags.add('concurrent-workstream-reconciliation-required')
    if d['removed']: flags.add('removal-review-required')
    return {'base':old['commit'],'head':new['commit'],'changed_paths':sorted(changed),'static_impacted_paths':sorted(impacted-changed),'suggested_workflows':sorted(tests & (WORKFLOWS|discovered)),'additional_review_suites':sorted(tests & ADDITIONAL),'selection_reasons':dict(sorted(reasons.items())),'active_workstream_overlap':overlaps,'manual_review_flags':sorted(flags),'authorizes_release':False,'limitations':'Advisory only; dynamic dependencies and current workstream heads must be reviewed. Never skip already-required tests.'}

def main():
    p=argparse.ArgumentParser(description=__doc__); p.add_argument('--inventory',required=True,type=Path); p.add_argument('--previous',type=Path); p.add_argument('--active-paths',type=Path); a=p.parse_args()
    current=json.loads(a.inventory.read_text()); out={'deployment_review':deployment_review(current)}
    if a.previous: out['test_selection']=selection(json.loads(a.previous.read_text()),current,json.loads(a.active_paths.read_text()) if a.active_paths else None)
    print(json.dumps(out,indent=2,ensure_ascii=True))
if __name__=='__main__': main()
