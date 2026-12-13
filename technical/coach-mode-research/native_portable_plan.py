"""Research-only native XLSX envelope for typed CSV and daily session order.
No original source mappings, actuals, authenticated baseline or write authority.
The JS typed plan and merge validators remain mandatory after binary extraction.
"""
import csv
import io
import json
import re
import sys
import zipfile
from xml.etree import ElementTree as ET

S = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
R = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}'
P = '{http://schemas.openxmlformats.org/package/2006/relationships}'
SCHEMA = 'bfit-portable-plan-v1'
HEADER = 'schema tenant program lineage revision base_revision id state date session order role exercise kind sets_min sets_max dose_min dose_max side_basis load_min load_max load_unit load_basis notes'.split()
HEADERS = {'Manifest': ['schema'], 'Prescriptions': HEADER, 'SessionOrder': ['date', 'sequence', 'session']}
NUMERIC = {'Manifest': set(), 'Prescriptions': {5, 6, 11, 15, 16, 17, 18, 20, 21}, 'SessionOrder': {2}}
PART = re.compile(r'\[Content_Types\]\.xml|_rels/\.rels|docProps/(?:core|app)\.xml|xl/(?:workbook|styles|sharedStrings)\.xml|xl/_rels/workbook\.xml\.rels|xl/theme/theme[1-9]\d{0,2}\.xml|xl/worksheets/sheet[1-9]\d{0,2}\.xml')
ID = re.compile(r'fixture-[a-z0-9-]{1,80}')
DATE = re.compile(r'\d{4}-\d{2}-\d{2}')
NUMBER = re.compile(r'(?:0|[1-9]\d{0,8})(?:\.\d{1,6})?')
MAX_BYTES = 10_000_000


class Hold(ValueError):
    pass


def valid_text(v):
    if not isinstance(v, str) or len(v) > 2200 or re.search(r'[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]|_x[0-9a-fA-F]{4}_', v):
        raise Hold('unsupported text')
    return v


def csv_text(rows):
    buf = io.StringIO(newline='')
    csv.writer(buf, quoting=csv.QUOTE_ALL, lineterminator='\r\n').writerows(rows)
    result = buf.getvalue()
    if len(result) > 4_000_000:
        raise Hold('CSV bound')
    return result


def grids_to_portable(grids):
    if set(grids) != set(HEADERS) or grids['Manifest'] != [['schema'], [SCHEMA]]:
        raise Hold('manifest or sheet set')
    for name, header in HEADERS.items():
        grid = grids[name]
        if not 1 <= len(grid) <= 5001 or grid[0] != header or any(len(row) != len(header) for row in grid):
            raise Hold('grid shape')
        for row in grid:
            for v in row:
                valid_text(v)
    rows = grids['Prescriptions']
    if len(rows) < 2:
        raise Hold('empty plan')
    meta = rows[1][:6]
    if meta[0] != 'bfit-typed-v2' or not all(ID.fullmatch(v) for v in meta[1:4]) or not all(re.fullmatch(r'[1-9]\d{0,9}', v) and int(v) <= 1_000_000_000 for v in meta[4:6]) or int(meta[4]) < int(meta[5]):
        raise Hold('invalid plan metadata')
    seen, membership = set(), {}
    for r in rows[1:]:
        if r[:6] != meta or not ID.fullmatch(r[6]) or r[6] in seen:
            raise Hold('mixed metadata or duplicate ID')
        seen.add(r[6])
        if r[7] == 'active' and DATE.fullmatch(r[8]) and ID.fullmatch(r[9]):
            membership.setdefault(r[8], set()).add(r[9])
        elif r[7] != 'deleted' or any(r[8:]):
            raise Hold('invalid state or placement')
    sequences = {}
    for date, sequence, session in grids['SessionOrder'][1:]:
        if not DATE.fullmatch(date) or not re.fullmatch(r'[1-9]\d?', sequence) or not 1 <= int(sequence) <= 50 or not ID.fullmatch(session):
            raise Hold('invalid daily order')
        slots = sequences.setdefault(date, {})
        if int(sequence) in slots or session in slots.values():
            raise Hold('duplicate daily order')
        slots[int(sequence)] = session
    if set(sequences) != set(membership):
        raise Hold('missing or foreign day')
    days = []
    for date, slots in sorted(sequences.items()):
        if sorted(slots) != list(range(1, len(slots)+1)) or set(slots.values()) != membership[date]:
            raise Hold('sequence membership mismatch')
        days.append({'date': date, 'sessions': [slots[i] for i in sorted(slots)]})
    return {'schema': SCHEMA, 'csv': csv_text(rows), 'days': days}


def portable_to_grids(portable):
    if not isinstance(portable, dict) or set(portable) != {'schema', 'csv', 'days'} or portable['schema'] != SCHEMA or not isinstance(portable['csv'], str) or len(portable['csv']) > 4_000_000 or not isinstance(portable['days'], list) or len(portable['days']) > 5000:
        raise Hold('invalid portable envelope')
    rows = list(csv.reader(io.StringIO(portable['csv'], newline=''), strict=True))
    order = [['date', 'sequence', 'session']]
    for day in portable['days']:
        if not isinstance(day, dict) or set(day) != {'date', 'sessions'} or not isinstance(day['sessions'], list) or not 1 <= len(day['sessions']) <= 50:
            raise Hold('invalid day')
        order.extend([day['date'], str(i), s] for i, s in enumerate(day['sessions'], 1))
        if len(order) > 5001:
            raise Hold('session bound')
    grids = {'Manifest': [['schema'], [SCHEMA]], 'Prescriptions': rows, 'SessionOrder': order}
    grids_to_portable(grids)
    return grids


def write_workbook(portable):
    from openpyxl import Workbook
    from openpyxl.styles import Font
    grids = portable_to_grids(portable)
    w = Workbook()
    w.remove(w.active)
    for name, rows in grids.items():
        s = w.create_sheet(name)
        s.freeze_panes = 'A2'
        for i, row in enumerate(rows, 1):
            for j, value in enumerate(row, 1):
                c = s.cell(i, j, value)
                c.data_type = 's'  # Even formula-looking strings are written as literal text.
                if i == 1:
                    c.font = Font(bold=True)
        for col in s.columns:
            s.column_dimensions[col[0].column_letter].width = min(36, max(13, len(str(col[0].value))+3))
    buf = io.BytesIO()
    w.save(buf)
    data = buf.getvalue()
    if read_workbook(data) != grids_to_portable(grids):
        raise Hold('native write/read mismatch')
    return data


def read_workbook(data):
    if not isinstance(data, bytes) or not 0 < len(data) <= MAX_BYTES:
        raise Hold('compressed size')
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            entries = z.infolist()
            names = {e.filename for e in entries}
            if len(entries) > 30 or len(names) != len(entries) or sum(e.file_size for e in entries) > 25_000_000 or any(not PART.fullmatch(e.filename) or e.flag_bits & 1 or e.file_size > 12_000_000 for e in entries):
                raise Hold('unsupported package')

            def xml(path):
                t = z.read(path).decode('utf-8-sig')
                if '\x00' in t or re.search(r'<!\s*(DOCTYPE|ENTITY)', t, re.I):
                    raise Hold('unsafe XML')
                return ET.fromstring(t)

            def literal(node):
                if node is None or len(node) != 1 or node[0].tag != S+'t' or len(node[0]):
                    raise Hold('unsupported rich or missing text')
                return node[0].text or ''

            for path in names:
                if path.endswith('.rels'):
                    rr = xml(path)
                    ids = [x.get('Id') for x in rr]
                    if rr.tag != P+'Relationships' or None in ids or len(set(ids)) != len(ids) or any(x.tag != P+'Relationship' or x.get('TargetMode', 'Internal') != 'Internal' for x in rr):
                        raise Hold('external or ambiguous relationship')
            root = xml('xl/workbook.xml')
            if root.tag != S+'workbook' or any(c.tag not in {S+x for x in ('workbookPr','workbookProtection','bookViews','sheets','definedNames','calcPr','fileVersion')} for c in root) or len(root.findall(S+'sheets')) != 1 or any(len(n) for n in root.findall(S+'definedNames')):
                raise Hold('unsupported workbook metadata')
            rels = {x.get('Id'): x for x in xml('xl/_rels/workbook.xml.rels')}
            shared = []
            if 'xl/sharedStrings.xml' in names:
                sr = xml('xl/sharedStrings.xml')
                if sr.tag != S+'sst' or len(sr) > 200_000 or any(x.tag != S+'si' for x in sr):
                    raise Hold('shared string bounds')
                shared = [literal(x) for x in sr]
            grids, used, chars = {}, set(), 0
            sheets = root.find(S+'sheets')
            if len(sheets) != len(HEADERS):
                raise Hold('exact sheet set')
            for sheet in sheets:
                name = sheet.get('name')
                if sheet.tag != S+'sheet' or name not in HEADERS or name in grids or sheet.get('state', 'visible') != 'visible':
                    raise Hold('unexpected or hidden sheet')
                rel = rels[sheet.get(R+'id')]
                target = rel.get('Target', '')
                path = target.lstrip('/') if target.startswith('/') else 'xl/'+target
                if rel.get('Type') != R[1:-1]+'/worksheet' or not re.fullmatch(r'xl/worksheets/sheet[1-9]\d{0,2}\.xml', path) or path in used:
                    raise Hold('invalid worksheet target')
                used.add(path)
                x = xml(path)
                allowed = {S+t for t in ('sheetPr','dimension','sheetViews','sheetFormatPr','cols','sheetData','pageMargins','pageSetup','printOptions','headerFooter')}
                if x.tag != S+'worksheet' or any(t.tag not in allowed for t in x) or len(x.findall(S+'sheetData')) != 1:
                    raise Hold('unsupported sheet feature')
                if any(v.get('zeroHeight','0') not in ('0','false') for v in x.findall(S+'sheetFormatPr')) or any(c.get('hidden','0') not in ('0','false') or float(c.get('width','1')) <= 0 for c in x.findall(S+'cols/'+S+'col')):
                    raise Hold('hidden dimensions')
                sd = x.find(S+'sheetData')
                if not 1 <= len(sd) <= 5001:
                    raise Hold('row bound')
                grid = []
                for i, row in enumerate(sd, 1):
                    if row.tag != S+'row' or row.get('r') != str(i) or row.get('hidden','0') not in ('0','false') or float(row.get('ht','1')) <= 0:
                        raise Hold('noncontiguous or hidden row')
                    values, seen = ['']*len(HEADERS[name]), set()
                    for c in row:
                        m = re.fullmatch(r'([A-Z]{1,2})([1-9]\d{0,5})', c.get('r',''))
                        if c.tag != S+'c' or not m or int(m[2]) != i or any(v.tag not in (S+'v',S+'is') for v in c) or len(c)>1:
                            raise Hold('formula or invalid cell')
                        col = 0
                        for ch in m[1]:
                            col = col*26+ord(ch)-64
                        if not 1 <= col <= len(values) or col in seen:
                            raise Hold('unexpected or duplicate cell')
                        seen.add(col)
                        typ, raw = c.get('t','n'), c.findtext(S+'v')
                        if typ == 'inlineStr' and raw is None:
                            value = literal(c.find(S+'is')) if len(c) else ''
                        elif typ == 's' and raw is not None and re.fullmatch(r'\d{1,6}',raw) and int(raw)<len(shared):
                            value = shared[int(raw)]
                        elif typ == 'n' and c.find(S+'is') is None and raw in (None,''):
                            value = ''
                        elif typ == 'n' and i>1 and col in NUMERIC[name] and NUMBER.fullmatch(raw or ''):
                            value = raw
                        else:
                            raise Hold('unsupported type or coerced date')
                        chars += len(valid_text(value))
                        if chars > 5_000_000:
                            raise Hold('text bound')
                        values[col-1] = value
                    grid.append(values)
                grids[name] = grid
            if used != {n for n in names if re.fullmatch(r'xl/worksheets/sheet[1-9]\d{0,2}\.xml',n)}:
                raise Hold('unreferenced worksheet')
            return grids_to_portable(grids)
    except (KeyError, TypeError, UnicodeError, ET.ParseError, zipfile.BadZipFile, RuntimeError, OverflowError) as e:
        raise Hold('invalid workbook') from e


def main():
    try:
        if len(sys.argv) != 2 or sys.argv[1] not in ('read','write'):
            raise Hold('usage')
        data = sys.stdin.buffer.read(MAX_BYTES+1)
        if len(data)>MAX_BYTES:
            raise Hold('input bound')
        result = write_workbook(json.loads(data)) if sys.argv[1]=='write' else json.dumps(read_workbook(data),ensure_ascii=True,separators=(',',':')).encode('utf-8')
        sys.stdout.buffer.write(result)
    except Exception:
        sys.stderr.write('Portable workbook held: invalid or unsupported input.\n')
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
