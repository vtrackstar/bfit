"""Read-only bounded OOXML layout inventory; never executes formulas or follows links."""
import io, re, posixpath, zipfile
from pathlib import PurePosixPath
from visibility_inventory import worksheet_visibility
from xml.etree import ElementTree as ET
S='{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
W='{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
R='{http://schemas.openxmlformats.org/officeDocument/2006/relationships}'
DAYS=['monday','tuesday','wednesday','thursday','friday','saturday','sunday']
MAX_BYTES=40_000_000
class Hold(ValueError): pass

def open_package(data):
    if len(data)>15_000_000: raise Hold('compressed size')
    z=zipfile.ZipFile(io.BytesIO(data))
    entries=z.infolist(); names=[e.filename for e in entries]
    if len(entries)>1500 or len(set(names))!=len(names) or sum(e.file_size for e in entries)>MAX_BYTES:
        z.close(); raise Hold('package limits or duplicate names')
    for e in entries:
        p=PurePosixPath(e.filename)
        if p.is_absolute() or '..' in p.parts or '\\' in e.filename or e.flag_bits&1 or e.file_size>15_000_000 or 'vbaproject' in e.filename.lower():
            z.close(); raise Hold('unsafe or unsupported package entry')
    return z

def xml(z,path):
    b=z.read(path)
    # Require UTF-8 XML; reject declarations that could enable entity expansion.
    try: t=b.decode('utf-8-sig')
    except UnicodeDecodeError: raise Hold('unsupported XML encoding')
    if '\x00' in t or re.search(r'<!\s*(DOCTYPE|ENTITY)',t,re.I): raise Hold('unsafe XML declaration')
    return ET.fromstring(t)

def text_content(node,tag):
    return ''.join(e.text or '' for e in node.iter(tag))

def classify(headers,name):
    norm=lambda s:' '.join(s.lower().split())
    h={norm(x) for x in headers}; n=norm(name)
    if len(h.intersection(DAYS))>=5: return 'horizontal-week'
    if 'exercise id' in h and ('session id' in h or 'set / bout #' in h): return 'relational-plan-or-log'
    if any(x in n for x in ['food','nutrition','recipe','tdee','tableau','size_list','date_selection','convert','settings']): return 'ancillary-review'
    return 'unclassified-review'

def inventory_xlsx(data):
    with open_package(data) as z:
        w=xml(z,'xl/workbook.xml'); rel=xml(z,'xl/_rels/workbook.xml.rels')
        rels={x.get('Id'):x for x in rel}; shared=[]
        if 'xl/sharedStrings.xml' in z.namelist():
            shared=[text_content(e,S+'t') for e in xml(z,'xl/sharedStrings.xml').findall(S+'si')]
        out=[]
        for s in w.find(S+'sheets'):
            r=rels[s.get(R+'id')]; t=r.get('Target','')
            if r.get('TargetMode')=='External': raise Hold('external worksheet')
            path=t.lstrip('/') if t.startswith('/') else posixpath.normpath('xl/'+t)
            if not path.startswith('xl/worksheets/') or not path.endswith('.xml'): raise Hold('unexpected worksheet target')
            root=xml(z,path); cells=[]; headers=[]; seen=set()
            try:
                visibility=worksheet_visibility(root)
                # A cell's coordinate must agree with its enclosing row before visibility is trusted.
                for vr in root.findall(S+'sheetData/'+S+'row'):
                    if any(not re.fullmatch(r'[A-Z]{1,3}'+re.escape(vr.get('r','')) , vc.get('r','')) for vc in vr.findall(S+'c')):
                        raise ValueError('cell row mismatch')
                if s.get('state','visible') not in ('visible','hidden','veryHidden'):
                    raise ValueError('unknown sheet state')
            except ValueError:
                visibility={'complete':False,'rows':[],'columns':[]}
            for row in root.findall('.//'+S+'sheetData/'+S+'row'):
                for c in row.findall(S+'c'):
                    a=c.get('r',''); v=c.find(S+'v'); f=c.find(S+'f'); i=c.find(S+'is'); typ=c.get('t','n')
                    if not re.fullmatch(r'[A-Z]{1,3}[1-9][0-9]{0,6}',a) or a in seen: raise Hold('invalid/duplicate address')
                    seen.add(a)
                    if len(seen)>200_000: raise Hold('cell limit')
                    if v is None and f is None and i is None: continue
                    raw=v.text if v is not None else None
                    if typ=='s' and raw is not None:
                        if not raw.isdigit() or int(raw)>=len(shared): raise Hold('shared string index')
                        raw=shared[int(raw)]
                    elif i is not None: raw=text_content(i,S+'t')
                    kind='formula' if f is not None else 'error' if typ=='e' else 'literal'
                    cells.append({'address':a,'kind':kind,'type':typ,'value':raw,'formula':f.text if f is not None else None})
                    if kind=='literal' and raw and int(re.search(r'\d+',a).group())<=5: headers.append(raw)
            merges=[m.get('ref') for m in root.findall('.//'+S+'mergeCell')]
            out.append({'name':s.get('name'),'state':s.get('state','visible'),'layout':classify(headers,s.get('name','')),'merges':merges,'cells':cells,'visibility':visibility,'review_required':True})
        return {'kind':'xlsx','sheets':out,'authority':'none','external_parts':sum('externalLinks/' in n for n in z.namelist())}

def _docx_paragraph(paragraph, index):
    ppr=paragraph.find(W+'pPr')
    style=ppr.find(W+'pStyle') if ppr is not None else None
    numpr=ppr.find(W+'numPr') if ppr is not None else None
    num_id=numpr.find(W+'numId') if numpr is not None else None
    ilvl=numpr.find(W+'ilvl') if numpr is not None else None
    breaks=[]
    for br in paragraph.iter(W+'br'):
        if br.get(W+'type')=='page': breaks.append('page')
        elif br.get(W+'type')=='column': breaks.append('column')
        else: breaks.append('line')
    if list(paragraph.iter(W+'lastRenderedPageBreak')): breaks.append('rendered-page')
    return {
        'index':index,
        'text':text_content(paragraph,W+'t'),
        'style':style.get(W+'val') if style is not None else None,
        'numbering':{
            'id':num_id.get(W+'val') if num_id is not None else None,
            'level':ilvl.get(W+'val') if ilvl is not None else None,
        } if numpr is not None else None,
        'breaks':breaks,
    }

def inventory_docx(data):
    with open_package(data) as z:
        root=xml(z,'word/document.xml'); body=root.find(W+'body'); blocks=[]
        if body is None: raise Hold('DOCX document body is missing')
        for idx,b in enumerate(body):
            if b.tag==W+'p':
                blocks.append({'index':idx,'kind':'paragraph',**_docx_paragraph(b,idx)})
            elif b.tag==W+'tbl':
                rows=[]
                for row_index,row in enumerate(b.findall(W+'tr')):
                    cells=[]
                    for cell_index,c in enumerate(row.findall(W+'tc')):
                        span=c.find(W+'tcPr/'+W+'gridSpan'); vm=c.find(W+'tcPr/'+W+'vMerge')
                        paragraphs=[_docx_paragraph(p,p_index) for p_index,p in enumerate(c.findall(W+'p'))]
                        cells.append({
                            'row':row_index,'column':cell_index,
                            'text':'\n'.join(p['text'] for p in paragraphs),
                            'paragraphs':paragraphs,
                            'span':span.get(W+'val') if span is not None else '1',
                            'vertical_merge':vm.get(W+'val','continue') if vm is not None else None,
                            'nested_table':c.find(W+'tbl') is not None,
                        })
                    rows.append(cells)
                blocks.append({'index':idx,'kind':'table','rows':rows})
            else: blocks.append({'index':idx,'kind':'unsupported-review'})
        return {'kind':'docx','blocks':blocks,'authority':'none','review_required':True}

def horizontal_candidates(sheet):
    """Return explicit weekday cell candidates only; no prescription parsing or publish authority."""
    if sheet['layout']!='horizontal-week': return {'disposition':'HOLD','reason':'layout','candidates':[]}
    rows={}
    for c in sheet['cells']:
        m=re.fullmatch(r'([A-Z]+)(\d+)',c['address']); rows.setdefault(int(m[2]),{})[m[1]]=c
    def label(c): return ' '.join((c.get('value') or '').lower().split()) if c and c['kind']=='literal' else ''
    matches=[]
    for r,cs in rows.items():
        if r>5: continue
        days={k:label(v) for k,v in cs.items() if label(v) in DAYS}
        if len(days)>=5 and len(set(days.values()))==len(days): matches.append((r,days))
    if len(matches)!=1: return {'disposition':'HOLD','reason':'weekday header ambiguous','candidates':[]}
    header,days=matches[0]; candidates=[]; issues=[]
    for r,cs in sorted(rows.items()):
        if r<=header: continue
        context=[c for k,c in cs.items() if k not in days]
        for col,day in days.items():
            c=cs.get(col)
            if not c or c['value'] in (None,''): continue
            if c['kind']!='literal' or c['type'] not in ('s','inlineStr','str'):
                issues.append({'address':c['address'],'reason':'non-text or calculated weekday cell'});continue
            candidates.append({'address':c['address'],'weekday':day,'raw':c['value'],'context':context,'review_required':True})
    return {'disposition':'HOLD' if issues or sheet['state']!='visible' else 'REVIEW_REQUIRED','candidates':candidates,'issues':issues,'authority':'none'}
