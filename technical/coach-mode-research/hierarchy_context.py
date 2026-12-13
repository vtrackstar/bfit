"""Read-only explicit single-column hierarchy context; no fill-forward or approval."""
import re


def point(value):
    m = re.fullmatch(r'([A-Z]{1,3})([1-9][0-9]{0,6})', value)
    if not m:
        raise ValueError('coordinate')
    col = 0
    for ch in m[1]:
        col = col * 26 + ord(ch) - 64
    row = int(m[2])
    if row > 1048576 or col > 16384:
        raise ValueError('bounds')
    return row, col


def hierarchy_context(sheet, columns, first, last):
    if type(first) is not int or type(last) is not int or not 1 <= first <= last <= 1048576 or last-first >= 366:
        raise ValueError('bounded reviewed row interval')
    if not isinstance(columns, dict) or set(columns) != {'phase','microcycle'} or len(set(columns.values())) != 2 or any(type(c) is not int or not 1<=c<=16384 for c in columns.values()):
        raise ValueError('explicit distinct hierarchy columns')
    v = sheet['visibility']
    if sheet['state'] != 'visible' or v['complete'] is not True:
        raise ValueError('visibility unresolved')
    if len(sheet['cells']) > 200000 or len(sheet['merges']) > 5000:
        raise ValueError('source limits')
    for field, maximum in [('rows',1048576),('columns',16384)]:
        if len(v[field])>5000 or any(len(x)!=2 or any(type(n) is not int for n in x) or not 1<=x[0]<=x[1]<=maximum for x in v[field]):
            raise ValueError('visibility ranges')
    def hidden(r,c):
        return any(a<=r<=b for a,b in v['rows']) or any(a<=c<=b for a,b in v['columns'])
    cells = {}
    for item in sheet['cells']:
        xy=point(item['address'])
        if xy in cells:
            raise ValueError('duplicate coordinate')
        cells[xy]=item
    cover={}
    for ref in sheet['merges']:
        a,b=ref.split(':'); r,c=point(a); t,k=point(b)
        if r>t or c>k:
            raise ValueError('reversed merge')
        for col in columns.values():
            if not c<=col<=k:
                continue
            for row in range(max(first,r),min(last,t)+1):
                xy=(row,col)
                if xy in cover:
                    raise ValueError('overlapping hierarchy merges')
                cover[xy]=(r,c,t,k,ref)
    rows=[]
    for r in range(first,last+1):
        result={'row':r}
        for role,c in columns.items():
            m=cover.get((r,c)); source=(m[0],m[1]) if m else (r,c)
            cell=cells.get(source); flags=[]
            if m and (m[1]!=c or m[3]!=c or m[0]<first or m[2]>last):
                flags.append('merge-scope-review')
            subordinate=cells.get((r,c))
            if source!=(r,c) and subordinate and (subordinate['kind']!='literal' or subordinate['value'] not in (None,'')):
                flags.append('subordinate-value-review')
            if hidden(r,c) or hidden(*source):
                flags.append('hidden-context')
            if cell is None or cell['value'] is None or not str(cell['value']).strip():
                flags.append('unlabeled')
            elif cell['kind']!='literal':
                flags.append('nonliteral-context')
            result[role]={'anchor':cell['address'] if cell and not flags else None,'merge':m[4] if m else None,'flags':flags,'reviewed':False}
        rows.append(result)
    return {'status':'REVIEW_REQUIRED','authority':'none','rows':rows,'assignmentAuthorized':False}
