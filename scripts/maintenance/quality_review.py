#!/usr/bin/env python3
"""Advisory consistency, static-size and dependency hygiene review of pinned Git blobs."""
import argparse
import gzip
import json
from pathlib import Path
import re
from repository_inventory import git, snapshot

AUTHORITY={
 'change-assurance':'docs/BFIT-ECOSYSTEM-CHANGE-ASSURANCE-STANDARD.md',
 'design':'BFIT_DESIGN_STANDARD.md',
 'editorial':'BFIT_EDITORIAL_STANDARD.md',
 'human-language':'docs/BFIT-HUMAN-LANGUAGE-STANDARD.md',
 'journey-standard':'docs/BFIT-PURPOSE-AND-USER-JOURNEY.md',
 'journey-contracts':'config/bfit-journeys.json',
 'free-example-standard':'docs/BFIT-FREE-EXAMPLE-WEEK-STANDARD.md',
 'free-paid-standard':'docs/BFIT-FREE-TO-PAID-PROGRAMMING-STANDARD.md',
 'scalability':'docs/BFIT-TECHNICAL-AND-SCALABILITY-STANDARD.md',
 'design-manifest':'assets/bfit-design-manifest.json',
 'exercise-snapshot':'exercise-library/catalog.json',
 'exercise-editorial-map':'exercise-library/README.md',
 'program-catalog':'config/bfit-program-catalog.json',
 'video-catalog':'config/bfit-video-review-catalog.json',
 'coaching-catalog':'config/bfit-coaching-billing-options.json',
 'milestone-standard':'milestones/BUILD_STANDARD.md',
 'owner-orientation':'OWNER-README.md',
}
def claim(text,pattern):
    m=re.search(pattern,text,re.I)
    return int(m.group(1).replace(',','')) if m else None

def documentation(read,paths):
    findings=[]; counts={}
    def note(code,path,**kw): findings.append(dict(code=code,path=path,**kw))
    def read_json(path):
        try: return json.loads(read(path))
        except (KeyError,ValueError,TypeError,UnicodeError):
            note('source-unavailable-or-invalid',path); return None
    def get_text(path):
        try: return read(path)
        except (KeyError,UnicodeError):
            note('source-unavailable',path); return ''
    def compare_count(path,declared,actual,field):
        if declared is None: note('count-claim-not-parsed',path,field=field,actual=actual)
        elif declared!=actual: note('count-drift',path,field=field,declared=declared,actual=actual)
    for key,path in AUTHORITY.items():
        if path not in paths: note('authority-path-missing',path,domain=key)
    j=read_json(AUTHORITY['journey-contracts'])
    if j is not None:
        try:
            resources=j['resources']; counts['journey_resources']=len(resources)
            counts['journeys']=sum(len(r['journeys']) for r in resources)
            if j.get('status')!='Consult per-journey contracts and verification evidence; this inventory is not release approval.':
                compare_count(AUTHORITY['journey-contracts'],claim(j.get('status',''),r'(\d[\d,]*)\s+journeys'),counts['journeys'],'status.journeys')
            for r in resources:
                if r['path'] not in paths: note('resource-path-missing',r['path'],registry=AUTHORITY['journey-contracts'])
        except (KeyError,TypeError,AttributeError): note('registry-shape-review',AUTHORITY['journey-contracts'])
    e=read_json(AUTHORITY['exercise-snapshot'])
    if e is not None:
        try:
            counts['exercise_entries']=len(e['entries'])
            compare_count(AUTHORITY['exercise-editorial-map'],claim(get_text(AUTHORITY['exercise-editorial-map']),r'contain\s+\*{0,2}(\d[\d,]*)\s+(?:written-reviewed\s+)?movement\s+records'),counts['exercise_entries'],'published entries')
        except (KeyError,TypeError): note('registry-shape-review',AUTHORITY['exercise-snapshot'])
    d=read_json(AUTHORITY['design-manifest'])
    if isinstance(d,dict):
        counts['design_pages']=len(d)
        for p in d:
            if p not in paths: note('design-page-missing',p)
    p=read_json(AUTHORITY['program-catalog']); v=read_json(AUTHORITY['video-catalog']); c=read_json(AUTHORITY['coaching-catalog'])
    if all(x is not None for x in (p,v,c)):
        try:
            counts['programs']=sum(len(g['items']) for g in p['groups'])
            counts['video_packages']=sum(len(f['prices']) for f in v['families'])
            counts['coaching_tiers']=len(c['tiers'])
            counts['catalog_total']=sum(counts[k] for k in ('programs','video_packages','coaching_tiers'))
            owner=get_text(AUTHORITY['owner-orientation'])
            compare_count(AUTHORITY['owner-orientation'],claim(owner,r'current catalog has\s+\*{0,2}(\d[\d,]*)\s+offerings'),counts['catalog_total'],'catalog total')
        except (KeyError,TypeError): note('commercial-shape-review',AUTHORITY['program-catalog'])
    return {'counts':counts,'findings':findings,'authority_paths':AUTHORITY,'limitations':['Counts describe the pinned source, not live offers, owner approval, provider data, or readiness.','A matching count does not prove semantic agreement. Historical claims are not globally rewritten.','Unrecognized schema or wording requires review.']}

def sizes(files,read):
    result=[]
    for f in files:
        p=f['path']
        if not p.endswith('.html') or f.get('mode')=='120000': continue
        b=read(p)
        result.append({'path':p,'bytes':len(b),'gzip_bytes':len(gzip.compress(b,compresslevel=9,mtime=0))})
    return sorted(result,key=lambda x:(-x['bytes'],x['path']))

def size_changes(old,new):
    a={r['path']:r for r in old}; b={r['path']:r for r in new}
    return [dict(path=p,source_delta=b[p]['bytes']-a[p]['bytes'],gzip_delta=b[p]['gzip_bytes']-a[p]['gzip_bytes']) for p in sorted(a.keys()&b.keys()) if a[p]!=b[p]]

def hygiene(files,read):
    findings=[]
    for f in files:
        p=f['path']; n=p.rsplit('/',1)[-1].lower()
        if f.get('mode')=='120000': findings.append({'path':p,'code':'symlink-review'})
        if re.fullmatch(r'\.env(?:\..+)?',n) and n not in {'.env.example','.env.sample','.env.template'} or n.endswith(('.pem','.p12','.pfx','.key')) or n in {'credentials.json','service-account.json','id_rsa','id_ed25519'}:
            findings.append({'path':p,'code':'sensitive-filename-review'})
        if not p.startswith('.github/workflows/') or not p.endswith(('.yml','.yaml')): continue
        for i,line in enumerate(read(p).decode('utf8').splitlines(),1):
            if re.search(r'\bnpm install\b',line):
                if re.search(r'\b(?:playwright|@axe-core/playwright)(?![\w/-])(?:\s|$|["\x27])',line):
                    findings.append({'path':p,'line':i,'code':'unpinned-browser-dependency-review'})
            m=re.search(r'\buses:\s*([^\s#]+)',line)
            if m and not m[1].startswith('./') and not re.search(r'@[a-f0-9]{40}$',m[1]):
                findings.append({'path':p,'line':i,'code':'action-ref-not-immutable-review'})
        if not re.search(r'(?m)^permissions:\s*$',read(p).decode('utf8')):
            findings.append({'path':p,'code':'workflow-top-level-permissions-review'})
    return {'findings':findings,'limitations':['Filename and workflow-pattern hygiene only, not a secret scanner, CVE audit, policy verdict or permissions verification.','Never prints credential values or changes workflow settings.']}

def report(repo,ref):
    s=snapshot(repo,ref); files={f['path']:f for f in s['files']}
    def raw(p):
        f=files[p]
        if f['mode']=='120000' or f['bytes']>2_000_000: raise KeyError(p)
        return git(repo,'cat-file','blob',f['sha'])
    return {'commit':s['commit'],'documentation':documentation(lambda p:raw(p).decode('utf8'),set(files)),'html_sizes':sizes(s['files'],raw),'hygiene':hygiene(s['files'],raw),'performance_limitations':'Source and reproducible gzip bytes only; not CDN transfer, request count, runtime or device speed.'}

def main():
    p=argparse.ArgumentParser(description=__doc__); p.add_argument('--repo',type=Path,required=True);p.add_argument('--ref',default='HEAD');p.add_argument('--compare-ref');a=p.parse_args()
    r=report(a.repo,a.ref)
    if a.compare_ref:
        old=report(a.repo,a.compare_ref);r['size_changes']=size_changes(old['html_sizes'],r['html_sizes'])
    print(json.dumps(r,ensure_ascii=True,indent=2))
if __name__=='__main__': main()
