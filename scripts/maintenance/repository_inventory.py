#!/usr/bin/env python3
"""Read-only candidate inventory for an existing local Git checkout.
No network, working-tree writes, provider calls, code execution or deletion.
Static edges are hints, not proof of dependency closure or retirement eligibility.
"""
import argparse
from collections import Counter, defaultdict
from html.parser import HTMLParser
import json
from pathlib import Path, PurePosixPath
import posixpath
import re
import subprocess
from urllib.parse import urlsplit, unquote

LIMIT=2_000_000
TEXT={'.html','.css','.js','.mjs','.cjs','.json','.py','.md','.yml','.yaml','.sql','.xml','.gs','.txt'}

def git(repo,*args):
    return subprocess.check_output(['git','-C',str(repo),*args],stderr=subprocess.PIPE)

def role(path):
    p=PurePosixPath(path); n=p.name; parts=p.parts
    if path.startswith('.github/workflows/'): return 'ci-workflow'
    if re.search(r'(^test[-_]|[.-](?:test|spec)\.)',n) or 'tests' in parts or n.startswith('test_'): return 'test'
    if path.startswith('technical/offline/'): return 'offline-development'
    if path.startswith(('shared/','assets/')): return 'shared-infrastructure'
    if path.startswith('config/'): return 'configuration'
    if path.startswith('scripts/'): return 'development-tooling'
    if p.suffix=='.md': return 'documentation-unclassified'
    if path.startswith(('docs/audit/','milestones/')) and p.suffix=='.json' and n!='manifest.json': return 'evidence-or-data-unverified'
    if path.startswith('technical/'): return 'technical-infrastructure'
    if path.startswith('docs/'): return 'documentation-or-preview'
    if path.startswith('exercise-library/'): return 'exercise-reference'
    if path.startswith(('guides/','milestones/')): return 'guide-or-adaptive-runtime'
    if path.startswith(('build/','services/','coaching/','policies/')): return 'commercial-surface-or-preview'
    if path.startswith('resources/'): return 'supporting-resource'
    if path=='index.html' or path.startswith('start/'): return 'hub-entry'
    return 'unverified'

class Markup(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True); self.refs=[]; self.ids=set(); self.duplicate_ids=[]; self.dynamic_base=False; self.css=[]; self.scripts=[]; self.context=None
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if a.get('style'): self.css.append(a['style'])
        if tag=='style': self.context='style'
        if tag=='script': self.context='script' if a.get('type','').strip().lower() in {'','module','text/javascript','application/javascript','text/ecmascript','application/ecmascript'} else 'data'
        if a.get('id'):
            if a['id'] in self.ids: self.duplicate_ids.append(a['id'])
            self.ids.add(a['id'])
        if tag=='base' and a.get('href'): self.dynamic_base=True
        for attr in ('src','href','poster','data'):
            if a.get(attr) and (attr!='data' or tag=='object'):
                self.refs.append(('navigation' if tag=='a' else 'resource',a[attr]))
    def handle_endtag(self,tag):
        if tag in {'script','style'}: self.context=None
    def handle_data(self,data):
        if self.context=='style': self.css.append(data)
        elif self.context=='script': self.scripts.append(data)
    def handle_startendtag(self,tag,attrs):
        self.handle_starttag(tag,attrs); self.handle_endtag(tag)

def resolve(source,value,paths):
    try: u=urlsplit(value)
    except ValueError: return None,'unresolved-syntax',None
    if u.scheme or u.netloc:
        if u.scheme=='https' and u.netloc=='vtrackstar.github.io' and (u.path.startswith('/bfit/') or u.path=='/bfit'):
            raw=unquote(u.path[len('/bfit/'):]); base=''
        else: return None,'external-or-special',None
    else:
        raw=unquote(u.path); base=posixpath.dirname(source)
        if not raw: return source,'present',unquote(u.fragment) or None
        if raw=='/bfit': raw=''; base=''
        elif raw.startswith('/bfit/'): raw=raw[len('/bfit/'):]; base=''
        elif raw.startswith('/'): return None,'root-relative-unverified',None
    t=posixpath.normpath(posixpath.join(base,raw))
    if t=='..' or t.startswith('../'): return None,'outside-repository',None
    if t=='.': t='index.html'
    if t not in paths and (raw.endswith('/') or t+'/index.html' in paths): t=t.rstrip('/')+'/index.html'
    return t,'present' if t in paths else 'missing-static-target',unquote(u.fragment) or None

JS=re.compile(r'''(?:\bimport\s*(?:[^;\n]*?\bfrom\s*)?|\bexport\s+[^;\n]*?\bfrom\s*|\brequire\s*\(\s*|\bimport\s*\(\s*)["'](\.{1,2}/[^"'\n]+)["']''')
CSS=re.compile(r'''url\(\s*["']?([^\s"')]+)["']?\s*\)|@import\s+["']([^"']+)["']''',re.I)

# Bound each Git request by both count and declared bytes. Only immutable tree
# blobs are read; the caller still applies the same file/encoding exclusions.
def batch_blobs(repo, entries, max_count=64, max_bytes=4*1024*1024):
    chunk=[]; size=0
    def load(items):
        if not items: return
        request=b''.join(f['sha'].encode('ascii')+b'\n' for _,f in items)
        try:
            raw=subprocess.check_output(['git','-C',str(repo),'cat-file','--batch'],input=request,stderr=subprocess.PIPE)
            pos=0; decoded=[]
            for p,f in items:
                end=raw.index(b'\n',pos)
                header=raw[pos:end].split()
                if len(header)!=3 or header[0]!=f['sha'].encode('ascii') or header[1]!=b'blob' or int(header[2])!=f['bytes']:
                    raise ValueError('unexpected Git batch header')
                start=end+1; stop=start+f['bytes']
                if raw[stop:stop+1]!=b'\n': raise ValueError('invalid Git batch framing')
                decoded.append((p,f,raw[start:stop])); pos=stop+1
            if pos!=len(raw): raise ValueError('unexpected Git batch tail')
        except (ValueError,subprocess.CalledProcessError):
            # Preserve legacy error/skip behavior on any failed batch; do not
            # silently accept an incomplete read or suppress actual dependencies.
            decoded=[]
            for p,f in items:
                try: data=git(repo,'cat-file','blob',f['sha'])
                except subprocess.CalledProcessError: data=None
                decoded.append((p,f,data))
        yield from decoded
    for p,f in entries:
        if chunk and (len(chunk)>=max_count or size+f['bytes']>max_bytes):
            yield from load(chunk); chunk=[]; size=0
        chunk.append((p,f)); size+=f['bytes']
    yield from load(chunk)

def snapshot(repo,ref):
    sha=git(repo,'rev-parse','--verify','--end-of-options',ref+'^{commit}').decode().strip()
    data=git(repo,'ls-tree','-r','-l','-z',sha)
    files={}; nonblobs=[]
    for entry in data.split(b'\0'):
        if not entry: continue
        meta,raw=entry.split(b'\t',1); mode,kind,blob,size=meta.decode().split()
        path=raw.decode('utf8','surrogateescape')
        if kind!='blob': nonblobs.append({'path':path,'kind':kind,'sha':blob}); continue
        files[path]={'path':path,'sha':blob,'bytes':int(size),'mode':mode,'role_hint':role(path),'lifecycle':'unverified'}
    edges=[]; notes=[]; anchors={}; storage_review=[]; duplicate_ids=[]; text_scanned=0; skipped=[]; paths=set(files)
    eligible=[]
    for p,f in sorted(files.items()):
        ext=PurePosixPath(p).suffix.lower()
        if f['mode']=='120000' or ext not in TEXT or f['bytes']>LIMIT:
            skipped.append(p); continue
        eligible.append((p,f))
    for p,f,raw in batch_blobs(repo,eligible):
        ext=PurePosixPath(p).suffix.lower()
        if raw is None: skipped.append(p); continue
        try: s=raw.decode('utf8')
        except UnicodeDecodeError: skipped.append(p); continue
        text_scanned+=1; refs=[]
        if ext=='.html':
            parser=Markup(); parser.feed(s); parser.close(); anchors[p]=parser.ids
            if parser.dynamic_base: notes.append({'path':p,'issue':'base URL requires manual resolution'})
            duplicate_ids.extend({'path':p,'id':i} for i in parser.duplicate_ids)
            refs.extend(parser.refs)
        if ext in {'.html','.js','.mjs','.cjs'}:
            script='\n'.join(parser.scripts) if ext=='.html' else s
            refs.extend(('module-literal',x) for x in JS.findall(script))
            if re.search(r'\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b|\bCacheStorage\b|\bcaches\b',script): storage_review.append(p)
        if ext in {'.css','.html'}:
            css='\n'.join(parser.css) if ext=='.html' else s
            refs.extend(('css-literal',a or b) for a,b in CSS.findall(css))
        for kind,value in set(refs):
            if value.startswith(('$'+'{','{','data:')): continue
            target,status,fragment=resolve(p,value,paths)
            if status=='external-or-special': continue
            if ext=='.html' and parser.dynamic_base and status!='unresolved-syntax' and not urlsplit(value).scheme: status='base-context-unverified'
            if target==p and not fragment: continue
            edges.append({'source':p,'target':target,'kind':kind,'status':status,'fragment':fragment})
    skipped.sort()  # legacy sorted traversal, including decode/read failures
    for e in edges:
        if e['fragment'] and e['target'] in anchors and e['fragment'] not in anchors[e['target']]: e['anchor_status']='not-static-verified'
    edges.sort(key=lambda e:(e['source'],e['target'] or '',e['kind'],e['fragment'] or '',e['status']))
    duplicates=defaultdict(list); groups=defaultdict(lambda:{'files':0,'bytes':0})
    for p,f in files.items():
        duplicates[f['sha']].append(p); group=p.split('/')[0] if '/' in p else '(root)'; groups[group]['files']+=1;groups[group]['bytes']+=f['bytes']
    return {'schema':1,'commit':sha,'tracked_files':len(files),'tracked_bytes':sum(f['bytes'] for f in files.values()),'groups':dict(groups),'files':[files[p] for p in sorted(files)],'role_counts':dict(Counter(f['role_hint'] for f in files.values())),'exact_blob_duplicates':[sorted(v) for v in duplicates.values() if len(v)>1],'static_edges':edges,'edge_status_counts':dict(Counter(e['status'] for e in edges)),'storage_review_paths':storage_review,'duplicate_static_ids':duplicate_ids,'text_files_scanned':text_scanned,'skipped_paths':skipped,'nonblob_entries':nonblobs,'review_notes':notes,'limitations':['Roles are path-based hints; all lifecycle decisions are unverified.','Static extraction is incomplete: computed imports, srcset, generated files, JS routes, HTML templates, Python/SQL dependencies, workflow triggers, external providers and offline caches require separate validation.','Missing static anchors can be dynamically generated; no automatic deletion, release or safety decision.','Does not execute repository code, test network URLs, measure performance, or read working-tree/private customer data.']}

def compare(old,new):
    a={f['path']:f for f in old['files']}; b={f['path']:f for f in new['files']}; removed=sorted(a.keys()-b.keys()); added=sorted(b.keys()-a.keys()); changed=sorted(p for p in a.keys()&b.keys() if (a[p]['sha'],a[p]['mode'])!=(b[p]['sha'],b[p]['mode']))
    return {'base':old['commit'],'head':new['commit'],'added':added,'removed':removed,'changed':changed,'byte_delta':new['tracked_bytes']-old['tracked_bytes'],'removed_with_previous_static_consumers':{p:sorted(set(e['source'] for e in old['static_edges'] if e['target']==p)) for p in removed},'requires_reconciliation':bool(added or removed or changed)}

def main():
    ap=argparse.ArgumentParser(description=__doc__); ap.add_argument('--repo',required=True,type=Path); ap.add_argument('--ref',default='HEAD'); ap.add_argument('--compare-ref'); a=ap.parse_args()
    result=snapshot(a.repo,a.ref)
    if a.compare_ref: result['change']=compare(snapshot(a.repo,a.compare_ref),result)
    print(json.dumps(result,indent=2,ensure_ascii=True))

if __name__=='__main__': main()
