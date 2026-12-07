#!/usr/bin/env python3
"""Inspect a supplied Pages artifact without extracting or executing it.
Only file metadata and hashes are returned. No deployment or exclusion approval.
"""
import argparse, hashlib, io, json, tarfile, zipfile
from pathlib import Path, PurePosixPath
from collections import defaultdict
from maintenance_review import initial_deployment_group

MAX_TOTAL=150_000_000
MAX_MEMBER=20_000_000
MAX_ENTRIES=20000

def canonical(name):
    if '\\' in name or name.startswith('/') or any(x=='..' for x in name.split('/')):
        raise ValueError('unsafe archive member path')
    p=str(PurePosixPath(name))
    if p=='.': return None
    return p

def digest(data):
    return hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()

def inspect_tar(t):
    out={};seen=set();total=0
    for i,m in enumerate(t):
        if i>=MAX_ENTRIES: raise ValueError('entry limit exceeded')
        p=canonical(m.name)
        if not p: continue
        if p in seen: raise ValueError('duplicate archive member')
        seen.add(p)
        if m.isdir(): continue
        if not m.isfile(): raise ValueError('nonregular archive member')
        total+=m.size
        if m.size>MAX_MEMBER or total>MAX_TOTAL: raise ValueError('archive size limit exceeded')
        with t.extractfile(m) as f: b=f.read(MAX_MEMBER+1)
        if len(b)!=m.size: raise ValueError('archive size mismatch')
        out[p]={'bytes':len(b),'sha':digest(b)}
    return out

def inspect_archive(path):
    if path.stat().st_size>MAX_TOTAL: raise ValueError('compressed archive limit exceeded')
    if zipfile.is_zipfile(path):
        with zipfile.ZipFile(path) as z:
            entries=z.infolist()
            if len(entries)>MAX_ENTRIES: raise ValueError('entry limit exceeded')
            seen=set(); regular=[]
            for m in entries:
                p=canonical(m.filename)
                if not p: continue
                if p in seen: raise ValueError('duplicate archive member')
                seen.add(p)
                if m.is_dir(): continue
                if (m.external_attr>>16)&0o170000 not in (0,0o100000): raise ValueError('nonregular zip member')
                regular.append((p,m))
            if len(regular)==1 and regular[0][0].endswith(('.tar','.tar.gz','.tgz')):
                m=regular[0][1]
                if m.file_size>MAX_TOTAL: raise ValueError('nested archive size limit exceeded')
                with tarfile.open(fileobj=io.BytesIO(z.read(m)),mode='r:*') as t: return inspect_tar(t)
            out={};total=0
            for p,m in regular:
                total+=m.file_size
                if m.file_size>MAX_MEMBER or total>MAX_TOTAL: raise ValueError('archive size limit exceeded')
                b=z.read(m)
                if len(b)!=m.file_size: raise ValueError('archive size mismatch')
                out[p]={'bytes':len(b),'sha':digest(b)}
            return out
    with tarfile.open(path,mode='r:*') as t: return inspect_tar(t)

def compare_archive(actual,expected,required):
    unknown=sorted(actual.keys()-expected.keys())
    mismatch=sorted(p for p in actual.keys()&expected.keys() if actual[p]['sha']!=expected[p]['sha'])
    missing=sorted(set(required)-actual.keys())
    groups=defaultdict(lambda:{'files':0,'bytes':0})
    for p,item in actual.items():
        g=groups[initial_deployment_group(p)];g['files']+=1;g['bytes']+=item['bytes']
    return {'deployment_groups':dict(groups),'archive_files':len(actual),'archive_uncompressed_bytes':sum(x['bytes'] for x in actual.values()),'matched_tracked_blobs':len(actual.keys()&expected.keys())-len(mismatch),'not_in_source':unknown,'different_bytes':mismatch,'missing_required_paths':missing,'source_paths_not_in_archive':sorted(expected.keys()-actual.keys()),'authorizes_deployment':False,'limitations':['A generated artifact may legitimately differ from tracked source.','Required list must be independently reconciled against all public and legacy routes, app contracts and runtime behavior.','Matching files do not prove live CDN publication or deployment safety.']}

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--archive',type=Path,required=True);p.add_argument('--inventory',type=Path,required=True);p.add_argument('--review',type=Path,required=True);a=p.parse_args()
    i=json.loads(a.inventory.read_text()); r=json.loads(a.review.read_text())['deployment_review']
    if i['commit']!=r['commit']: raise ValueError('inventory and review revision mismatch')
    expected={x['path']:x for x in i['files']}; required=r['preserve_candidates']+r['promoted_by_static_closure']
    print(json.dumps({'source_commit':i['commit'],**compare_archive(inspect_archive(a.archive),expected,required)},indent=2))
if __name__=='__main__': main()
