#!/usr/bin/env python3
"""Create a non-deployable shadow archive from a verified public Pages artifact.
The experiment only considers explicit test-file patterns; all other files retained.
No Git writes, extraction, deployment or automatic retirement.
"""
import argparse, gzip, io, json, re, tarfile
from pathlib import Path, PurePosixPath
from archive_review import inspect_archive,digest,compare_archive
from repository_inventory import git

def eligible(p):
    return bool(re.fullmatch(r'technical/tests/test_[^/]+\.py',p) or re.fullmatch(r'tests/[^/]+(?:\.spec\.mjs|\.config\.mjs|-browser\.py|-regression\.cjs)',p))

def plan(actual,inventory,review,read):
    source={f['path']:f for f in inventory['files']}
    required=set(review['preserve_candidates']+review['promoted_by_static_closure'])
    if inventory['commit']!=review['commit']: raise ValueError('revision mismatch')
    if set(actual)-source.keys() or any(x['sha']!=source[p]['sha'] for p,x in actual.items()) or required-set(actual):
        raise ValueError('source/archive parity or preservation not established')
    candidates={p for p in actual if eligible(p) and p not in required}
    kept=set(actual)-candidates
    blocked={}
    for edge in inventory['static_edges']:
        if edge.get('target') in candidates:
            blocked.setdefault(edge['target'],set()).add(edge['source'])
    # Conservatively preserve candidates with any literal name/stem occurrence in
    # ANY other published blob, including documentation, tests and binary data.
    # Stem matching overflags deliberately; absence is not proof of non-use.
    patterns={p:{p.encode(),PurePosixPath(p).name.encode(),PurePosixPath(p).stem.encode()} for p in candidates}
    for p in sorted(actual):
        data=read(p)
        if digest(data)!=actual[p]['sha']: raise ValueError('blob changed during review')
        for q,terms in patterns.items():
            if p!=q and any(t in data for t in terms): blocked.setdefault(q,set()).add(p)
    omitted=candidates-blocked.keys(); retained=kept|blocked.keys()
    assert retained|omitted==set(actual) and not retained&omitted and required<=retained
    return {'commit':inventory['commit'],'original_files':len(actual),'original_bytes':sum(v['bytes'] for v in actual.values()),'omitted_paths':sorted(omitted),'retained_paths':sorted(retained),'blocked_candidates':{p:sorted(v) for p,v in sorted(blocked.items())},'omitted_bytes':sum(actual[p]['bytes'] for p in omitted),'authorizes_deployment':False,'limitations':['Only narrow test-file patterns considered; even these are not approved for exclusion.','Literal scans cannot prove absence of dynamic, external or historical consumers.','Shadow archive is a non-published experiment; separate runtime, route, app and recovery validation required.']}

def write_shadow(path,actual,retained,read):
    # Exclusive creation, no extraction, stable file ordering and timestamps.
    with path.open('xb') as out, gzip.GzipFile(filename='',fileobj=out,mode='wb',mtime=0,compresslevel=9) as gz, tarfile.open(fileobj=gz,mode='w|') as tar:
        for p in retained:
            data=read(p)
            if digest(data)!=actual[p]['sha']: raise ValueError('source parity lost')
            info=tarfile.TarInfo(p);info.size=len(data);info.mode=0o644;info.mtime=0
            tar.addfile(info,io.BytesIO(data))

def run(repo,archive,inventory,review,output):
    actual=inspect_archive(archive); files={f['path']:f for f in inventory['files']}
    if output.exists(): raise ValueError('refusing overwrite')
    def read(p):return git(repo,'cat-file','blob',files[p]['sha'])
    result=plan(actual,inventory,review,read)
    write_shadow(output,actual,result['retained_paths'],read)
    verified=inspect_archive(output)
    if verified!={p:actual[p] for p in result['retained_paths']}: raise ValueError('shadow archive parity failed')
    result.update(shadow_files=len(verified),shadow_uncompressed_bytes=sum(v['bytes'] for v in verified.values()),shadow_gzip_archive_bytes=output.stat().st_size,retained_byte_parity=True)
    return result

def main():
    p=argparse.ArgumentParser(description=__doc__)
    for name in ('repo','archive','inventory','review','output'): p.add_argument('--'+name,type=Path,required=True)
    a=p.parse_args();i=json.loads(a.inventory.read_text());r=json.loads(a.review.read_text())['deployment_review']
    print(json.dumps(run(a.repo,a.archive,i,r,a.output),indent=2))
if __name__=='__main__':main()
