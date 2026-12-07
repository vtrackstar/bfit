#!/usr/bin/env python3
"""Inspect already-fetched remote branches, never fetch or delete anything."""
import argparse,json,subprocess
from pathlib import Path
from repository_inventory import git

def classify(ahead,protected=False,workflow_reference=False):
    if protected: return 'protected-workstream'
    if workflow_reference: return 'workflow-reference-review'
    if ahead==0: return 'reachable-history-candidate'
    return 'unique-ancestry-review'

def review(repo):
    base=git(repo,'rev-parse','refs/remotes/origin/main^{commit}').decode().strip()
    refs=git(repo,'for-each-ref','--format=%(refname)%09%(objectname)%09%(symref)','refs/remotes/origin/').decode().splitlines()
    workflows=[]
    for p in git(repo,'ls-tree','-r','--name-only',base,'.github/workflows').decode().splitlines():
        if p.endswith(('.yml','.yaml')): workflows.append((p,git(repo,'show',base+':'+p).decode('utf8','replace')))
    results=[]
    for line in refs:
        ref,sha,symref=line.split('\t')
        if symref or ref=='refs/remotes/origin/main':continue
        name=ref.removeprefix('refs/remotes/origin/')
        behind,ahead=map(int,git(repo,'rev-list','--left-right','--count',base+'...'+sha).split())
        matches=[p for p,s in workflows if name in s]
        protected= name in {'coach-bryan-weekly-program-support','paid-hypertrophy-recomposition','paid-program-safety-registration'} or name.startswith(('test/offline-browser','maintenance/','release/master-integration','prep/operations-integration','design/human-experience','audit/free-guide-value'))
        results.append({'branch':name,'sha':sha,'ahead':ahead,'behind':behind,'literal_workflow_references':matches,'classification':classify(ahead,protected,bool(matches))})
    return {'base':base,'branches_examined':len(results),'branches':results,'authorizes_retirement':False,'limitations':['Only already-fetched origin refs; compare against current GitHub branch list and open/closed PR records.','Zero ahead proves commit reachability at this baseline, not lack of external consumers or permission to delete.','Literal workflow matches are conservative; dynamic triggers, external links, owner intent, active PRs and archives require reconciliation.','Nonzero ahead may include patch-equivalent commits; never assume those changes are obsolete.']}

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--repo',type=Path,required=True);a=p.parse_args()
    print(json.dumps(review(a.repo),indent=2))
