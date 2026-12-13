"""Research-only narrow native XLSX boundary for mixed-workbook-grid.mjs.
Return literal string grids; the JS schema and trusted source review still must validate them.
Never execute formulas, macros, relationships, or date/number coercion outside numeric fields.
"""
import io
import posixpath
import re
import zipfile
from xml.etree import ElementTree as ET

S = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
R = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}'
P = '{http://schemas.openxmlformats.org/package/2006/relationships}'
WIDTHS = {'Manifest': 7, 'Prescriptions': 30, 'SprintGroups': 4, 'SourceCells': 7, 'SourceLinks': 4}
NUMERIC = {'Manifest': {5, 6}, 'Prescriptions': {5, 9, 10, 11, 12, 14, 15, 19, 20, 21, 22, 24, 25, 26, 27, 28, 30}, 'SprintGroups': {2, 3, 4}, 'SourceCells': set(), 'SourceLinks': {3}}
ALLOWED = re.compile(r'\[Content_Types\]\.xml|_rels/\.rels|docProps/(?:core|app)\.xml|xl/(?:workbook|styles|sharedStrings)\.xml|xl/_rels/workbook\.xml\.rels|xl/theme/theme[1-9]\d{0,2}\.xml|xl/worksheets/sheet[1-9]\d{0,2}\.xml')


class Hold(ValueError):
    pass


def read_grid(data):
    if not isinstance(data, bytes) or not 0 < len(data) <= 10_000_000:
        raise Hold('compressed size')
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            entries = z.infolist()
            names = {e.filename for e in entries}
            if len(entries) > 30 or len(names) != len(entries) or sum(e.file_size for e in entries) > 25_000_000:
                raise Hold('package bounds')
            if any(not ALLOWED.fullmatch(e.filename) or e.flag_bits & 1 or e.file_size > 12_000_000 for e in entries):
                raise Hold('unsupported package part')

            def xml(path):
                t = z.read(path).decode('utf-8-sig')
                if '\x00' in t or re.search(r'<!\s*(DOCTYPE|ENTITY)', t, re.I):
                    raise Hold('unsafe XML')
                return ET.fromstring(t)

            def literal(node):
                if node is None:
                    return ''
                # Narrow plain text; reject phonetics, rich text, OOXML escapes rather than reinterpret.
                if any(c.tag != S+'t' for c in node) or len(node) != 1:
                    raise Hold('unsupported rich text')
                return node[0].text or ''

            for path in names:
                if path.endswith('.rels'):
                    relroot = xml(path)
                    if any(x.tag != P+'Relationship' or x.get('TargetMode', 'Internal') != 'Internal' for x in relroot):
                        raise Hold('external relationship')
            root = xml('xl/workbook.xml')
            if root.tag != S+'workbook' or root.find(S+'externalReferences') is not None or root.find(S+'definedNames') is not None:
                raise Hold('unsupported workbook metadata')
            relroot = xml('xl/_rels/workbook.xml.rels')
            rels = {x.get('Id'): x for x in relroot}
            if len(rels) != len(relroot):
                raise Hold('duplicate relationship')
            shared = []
            if 'xl/sharedStrings.xml' in names:
                sr = xml('xl/sharedStrings.xml')
                if len(sr) > 200_000 or any(x.tag != S+'si' for x in sr):
                    raise Hold('shared string bounds')
                shared = [literal(x) for x in sr]
            grids, used, total, chars = {}, set(), 0, 0
            sheets = root.find(S+'sheets')
            if sheets is None or len(sheets) != len(WIDTHS):
                raise Hold('exact sheet set required')
            for sheet in sheets:
                name = sheet.get('name')
                if name not in WIDTHS or name in grids or sheet.get('state', 'visible') != 'visible':
                    raise Hold('unexpected or hidden sheet')
                rel = rels[sheet.get(R+'id')]
                target = rel.get('Target', '')
                path = target.lstrip('/') if target.startswith('/') else posixpath.normpath('xl/'+target)
                if rel.get('Type') != R[1:-1]+'/worksheet' or not re.fullmatch(r'xl/worksheets/sheet[1-9]\d{0,2}\.xml', path) or path in used:
                    raise Hold('invalid sheet relationship')
                used.add(path)
                x = xml(path)
                if x.tag != S+'worksheet' or any(x.find(S+t) is not None for t in ('mergeCells', 'hyperlinks', 'drawing', 'autoFilter', 'extLst', 'sheetProtection')):
                    raise Hold('unsupported sheet features')
                if any(c.get('hidden','0') not in ('0','false') or c.get('width') == '0' for c in x.findall(S+'cols/'+S+'col')):
                    raise Hold('hidden columns')
                sd = x.find(S+'sheetData')
                if sd is None or not 1 <= len(sd) <= 20001:
                    raise Hold('row bounds')
                grid = []
                for i, row in enumerate(sd, 1):
                    if row.tag != S+'row' or row.get('r') != str(i) or row.get('hidden','0') not in ('0','false') or row.get('ht') == '0':
                        raise Hold('noncontiguous or hidden row')
                    values, seen = ['']*WIDTHS[name], set()
                    total += len(values)
                    if total > 250_000:
                        raise Hold('grid size')
                    for c in row:
                        m = re.fullmatch(r'([A-Z]{1,2})([1-9]\d{0,5})', c.get('r',''))
                        if c.tag != S+'c' or not m or int(m[2]) != i or c.find(S+'f') is not None:
                            raise Hold('invalid cell or formula')
                        col = 0
                        for ch in m[1]:
                            col = col*26 + ord(ch)-64
                        if not 1 <= col <= len(values) or col in seen:
                            raise Hold('unexpected or duplicate cell')
                        seen.add(col)
                        typ = c.get('t','n')
                        raw = c.findtext(S+'v')
                        if typ == 'inlineStr':
                            value = literal(c.find(S+'is'))
                        elif typ == 's' and raw is not None and re.fullmatch(r'\d{1,6}',raw) and int(raw)<len(shared):
                            value = shared[int(raw)]
                        elif typ == 'str':
                            value = raw or ''
                        elif typ == 'n' and raw in (None,''):
                            value = ''
                        elif typ == 'n' and i>1 and col in NUMERIC[name] and re.fullmatch(r'(?:0|[1-9]\d{0,8})(?:\.\d{1,6})?',raw or ''):
                            value = raw
                        else:
                            raise Hold('unsupported cell type or coerced date')
                        if len(value)>17000 or re.search(r'_x[0-9a-fA-F]{4}_',value):
                            raise Hold('unsupported text encoding')
                        chars += len(value)
                        if chars > 5_000_000:
                            raise Hold('text bounds')
                        values[col-1] = value
                    grid.append(values)
                grids[name] = grid
            if used != {n for n in names if re.fullmatch(r'xl/worksheets/sheet[1-9]\d{0,2}\.xml',n)}:
                raise Hold('unreferenced worksheet')
            return grids
    except (KeyError, TypeError, UnicodeError, ET.ParseError, zipfile.BadZipFile, RuntimeError, OverflowError) as e:
        raise Hold('invalid native workbook') from e
