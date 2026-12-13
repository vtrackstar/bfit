"""Read-only selected calendar source bridge; date proposals are not approved."""
import hashlib, re, posixpath
from datetime import date, timedelta
from decimal import Decimal
from layout_inventory import inventory_xlsx, open_package, xml, S, R, Hold

DAYS = ['monday','tuesday','wednesday','thursday','friday','saturday','sunday']


def point(address):
    m = re.fullmatch(r'([A-Z]{1,3})([1-9]\d{0,6})', address)
    if not m:
        raise Hold('invalid coordinate')
    col = 0
    for ch in m[1]:
        col = col * 26 + ord(ch) - 64
    row = int(m[2])
    if col > 16384 or row > 1048576:
        raise Hold('coordinate bounds')
    return row, col


def serial_date(raw, epoch1904):
    if not isinstance(raw, str) or not re.fullmatch(r'\d{1,7}(?:\.0+)?', raw):
        raise Hold('noninteger date serial')
    n = int(Decimal(raw))
    if not 0 <= n <= 2958465 or (not epoch1904 and n < 61):
        raise Hold('unsupported date serial')
    try:
        return date(1904,1,1) + timedelta(days=n) if epoch1904 else date(1899,12,30) + timedelta(days=n)
    except OverflowError:
        raise Hold('date out of range')


def selected_calendar(data, sheet_index, date_column, first_row, last_row):
    if type(sheet_index) is not int or sheet_index < 0 or not re.fullmatch(r'[A-Z]{1,3}', date_column) or type(first_row) is not int or type(last_row) is not int or not 2 <= first_row <= last_row <= 1048576 or last_row-first_row >= 366:
        raise Hold('explicit bounded calendar scope required')
    inventory = inventory_xlsx(data)
    if sheet_index >= len(inventory['sheets']):
        raise Hold('sheet index')
    sheet = inventory['sheets'][sheet_index]
    v = sheet['visibility']
    if sheet['state'] != 'visible' or not v['complete']:
        raise Hold('sheet visibility unresolved')
    def hidden(r,c):
        return any(a<=r<=b for a,b in v['rows']) or any(a<=c<=b for a,b in v['columns'])
    cells = {c['address']:c for c in sheet['cells']}
    header_row = first_row-1
    axis = {}
    for c in cells.values():
        r,k = point(c['address'])
        label = str(c['value'] or '').strip().lower()
        if r == header_row and c['kind']=='literal' and label in DAYS:
            if label in axis or hidden(r,k):
                raise Hold('ambiguous or hidden weekday header')
            axis[label] = k
    if set(axis) != set(DAYS):
        raise Hold('complete weekday axis required')
    date_col = point(date_column+str(first_row))[1]
    if date_col in axis.values():
        raise Hold('date column overlaps weekdays')
    with open_package(data) as z:
        w = xml(z,'xl/workbook.xml')
        prop = w.find(S+'workbookPr')
        flag = prop.get('date1904','0') if prop is not None else '0'
        if flag not in ('0','1','false','true'):
            raise Hold('unknown date epoch')
        rel = xml(z,'xl/_rels/workbook.xml.rels')
        rid = w.find(S+'sheets')[sheet_index].get(R+'id')
        matches = [x for x in rel if x.get('Id')==rid]
        if len(matches)!=1 or matches[0].get('TargetMode')=='External':
            raise Hold('worksheet target unresolved')
        target = matches[0].get('Target','')
        path = target.lstrip('/') if target.startswith('/') else posixpath.normpath('xl/'+target)
        if not path.startswith('xl/worksheets/') or not path.endswith('.xml'):
            raise Hold('unexpected worksheet target')
        root = xml(z,path)
        styles = xml(z,'xl/styles.xml')
        formats = {x.get('numFmtId'):x.get('formatCode') for x in styles.findall(S+'numFmts/'+S+'numFmt')}
        xfs = styles.find(S+'cellXfs')
        if xfs is None:
            raise Hold('date styles unavailable')
        raw = {c.get('r'):c for c in root.findall(S+'sheetData/'+S+'row/'+S+'c')}
        # Exact allowlist, not a general Excel format parser.
        date_formats = {'14','15','16','17','22'}
        custom = {'d"-"mmm"-"yyyy','m/d/yyyy','mm/dd/yyyy','yyyy-mm-dd','dd/mm/yyyy'}
        def date_style(c):
            n = c.get('s','0')
            if not n.isdecimal() or int(n)>=len(xfs):
                return False
            k = xfs[int(n)].get('numFmtId')
            return k in date_formats or formats.get(k,'').lower() in custom
        proposals, previous, group = [], None, None
        for r in range(first_row,last_row+1):
            a = date_column+str(r); c = raw.get(a)
            if c is None or hidden(r,date_col) or c.get('t','n')!='n' or not date_style(c):
                raise Hold('date cell missing, hidden or not supported date style')
            d = serial_date(c.findtext(S+'v'),flag in ('1','true'))
            if d.weekday()!=0 or (previous and d-previous!=timedelta(days=7)):
                raise Hold('nonconsecutive Monday dates')
            f = c.find(S+'f'); origin = 'literal'
            if f is not None:
                if previous is None:
                    raise Hold('literal date anchor required')
                expected = date_column+str(r-1)+'+7'
                if f.get('t')=='shared':
                    si = f.get('si')
                    if not si or not si.isdecimal():
                        raise Hold('shared formula identity')
                    if f.text:
                        m = re.fullmatch(date_column+str(r)+':'+date_column+r'([1-9]\d{0,6})',f.get('ref',''))
                        if f.text!=expected or not m or not r<=int(m[1])<=1048576:
                            raise Hold('unsupported shared date master')
                        group = (si,int(m[1]))
                        origin = 'shared-master-cache'
                    elif group and group[0]==si and r<=group[1] and f.get('ref') is None:
                        origin = 'shared-follower-cache'
                    else:
                        raise Hold('unanchored shared date follower')
                elif f.get('t') in (None,'normal') and f.text==expected:
                    group = None; origin = 'formula-cache'
                else:
                    raise Hold('unsupported date formula')
            else:
                group = None
            proposals.append({'row':r,'monday':d.isoformat(),'sourceAddress':a,'origin':origin,'reviewed':False})
            previous = d
    merges = []
    for ref in sheet['merges']:
        a,b = ref.split(':'); r,c = point(a); t,k = point(b)
        if r>t or c>k:
            raise Hold('invalid merge')
        merges.append((r,c,t,k,ref))
    if len(merges)>5000:
        raise Hold('merge limit')
    entries, covered, blank, outside = [], 0, 0, 0
    date_by_row = {x['row']:date.fromisoformat(x['monday']) for x in proposals}
    for c in cells.values():
        r,k = point(c['address'])
        if k in axis.values() and r>header_row and not first_row<=r<=last_row and (c['kind']!='literal' or c['value'] not in (None,'')):
            outside += 1
    at = {point(c['address']):c for c in cells.values()}
    for r in range(first_row,last_row+1):
        for offset,day in enumerate(DAYS):
            k=axis[day]; c=at.get((r,k)); refs=[m for m in merges if m[0]<=r<=m[2] and m[1]<=k<=m[3]]
            if len(refs)>1:
                raise Hold('overlapping calendar merges')
            subordinate = bool(refs and (r,k)!=refs[0][:2])
            if subordinate:
                if c and (c['kind']!='literal' or c['value'] not in (None,'')):
                    raise Hold('nonempty subordinate cell')
                covered += 1; continue
            if c is None or (c['kind']=='literal' and c['value'] in (None,'')):
                blank += 1; continue
            flags = ['prescription-review-required']
            if refs: flags.append('merged-scope-review')
            if hidden(r,k): flags.append('hidden-source')
            if c['kind']!='literal' or c['type'] not in ('s','str','inlineStr'): flags.append('nonliteral-or-nontext')
            entries.append({'address':c['address'],'position':[r,k],'proposedDate':(date_by_row[r]+timedelta(days=offset)).isoformat(),'flags':flags,'valueOrigin':c['kind']})
    return {'status':'REVIEW_REQUIRED','authority':'none','sourceFingerprint':hashlib.sha256(data).hexdigest(),'sheetIndex':sheet_index,'weekDates':proposals,'entries':entries,'coverage':{'positions':len(proposals)*7,'populated':len(entries),'mergeCovered':covered,'blank':blank,'outsideScopePopulated':outside},'requiresHorizonDecision':len(proposals)*7>366,'assignmentAuthorized':False}


def draft_input(data, sheet_index, date_column, first_row, last_row, scope_confirmed=False):
    """Build a local review envelope, never a publishable program or verified consent."""
    if type(scope_confirmed) is not bool:
        raise Hold('invalid review choice')
    result = selected_calendar(data,sheet_index,date_column,first_row,last_row)
    if result['coverage']['outsideScopePopulated']:
        raise Hold('populated weekday cells outside selected scope')
    sheet = inventory_xlsx(data)['sheets'][sheet_index]
    cells = {c['address']:c for c in sheet['cells']}
    if len(result['entries'])>512:
        raise Hold('manifest region limit')
    regions, candidates, coords = [], [], []
    part = 'sheet-'+str(sheet_index)
    for e in result['entries']:
        cell = cells[e['address']]
        row,col = e['position']; ident = 'cell-'+e['address']
        hidden = 'hidden-source' in e['flags']
        literal = cell['kind']=='literal' and cell['type'] in ('s','str','inlineStr')
        raw = cell['value'] if literal and not hidden else ''
        if not isinstance(raw,str): raw = ''
        rest = raw.strip().lower() in ('off','rest','rest day') and 'merged-scope-review' not in e['flags']
        origin = 'literal' if literal else 'formula-cache' if cell['kind']=='formula' and cell['value'] is not None else 'formula-missing' if cell['kind']=='formula' else 'unknown'
        regions.append({'id':ident,'part':part,'range':[row,col,row,col],'visibility':'hidden' if hidden else 'visible','role':'program','roleReviewed':scope_confirmed})
        candidates.append({'id':ident,'region':ident,'position':[row,col],'kind':'instruction' if rest else 'unresolved','raw':raw,'valueOrigin':origin,'criticalIssues':[] if rest else e['flags']})
        coords.append({'part':part,'position':[row,col]})
    fp = result['sourceFingerprint']
    return {'manifest':{'version':1,'source':{'fingerprint':fp,'format':'xlsx','parserVersion':'calendar-source-v1'},'requestedDomains':['training'],'regions':regions,'candidates':candidates},'inventory':{'fingerprint':fp,'complete':True,'coordinates':coords},'scopeConfirmed':scope_confirmed}
