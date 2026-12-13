"""Private local byte-to-inventory adapter. Not a hostile-upload service.
Read bytes from stdin, no source writes; never execute macros, formulas, or external links.
"""
import hashlib
import json
import re
import sys
import posixpath
from layout_inventory import inventory_xlsx, open_package, xml, S, R, Hold

MAX_INPUT = 15_000_000
MAX_OUTPUT = 24_000_000
P = '{http://schemas.openxmlformats.org/package/2006/relationships}'


def extract_native(data):
    if not isinstance(data, bytes) or not 0 < len(data) <= MAX_INPUT:
        raise Hold('input size')
    # Fail closed on workbook features that this narrow adapter cannot safely account for.
    with open_package(data) as z:
        names = set(z.namelist())
        for name in names:
            if name.endswith('.rels'):
                rel = xml(z, name)
                if rel.tag != P+'Relationships':
                    raise Hold('relationship root')
                ids = set()
                for item in rel:
                    key = item.get('Id')
                    if item.tag != P+'Relationship' or not key or key in ids or item.get('TargetMode', 'Internal') != 'Internal':
                        raise Hold('ambiguous or external relationship')
                    ids.add(key)
            if 'externallinks/' in name.lower() or 'vbaproject' in name.lower():
                raise Hold('unsupported external or macro part')
        # Avoid missing worksheets from duplicate/unused workbook relationships.
        workbook = xml(z, 'xl/workbook.xml')
        rels = xml(z, 'xl/_rels/workbook.xml.rels')
        byid = {x.get('Id'): x for x in rels}
        container = workbook.find(S+'sheets')
        if workbook.tag != S+'workbook' or container is None or not 1 <= len(container) <= 200:
            raise Hold('workbook sheet bounds')
        used = set()
        sheet_names = set()
        for sheet in container:
            rel = byid.get(sheet.get(R+'id'))
            if sheet.tag != S+'sheet' or rel is None or rel.get('Type') != R[1:-1]+'/worksheet':
                raise Hold('invalid worksheet relationship')
            name = sheet.get('name')
            if not name or name.casefold() in sheet_names:
                raise Hold('duplicate or missing sheet name')
            sheet_names.add(name.casefold())
            target = rel.get('Target', '')
            if '\\' in target or '..' in target.split('/') or '%' in target or '?' in target or '#' in target:
                raise Hold('unsupported worksheet target')
            path = target.lstrip('/') if target.startswith('/') else posixpath.normpath('xl/'+target)
            if not re.fullmatch(r'xl/worksheets/[^/]+\.xml', path) or path not in names or path in used:
                raise Hold('invalid or repeated worksheet target')
            used.add(path)
        sheet_parts = {n for n in names if re.fullmatch(r'xl/worksheets/[^/]+\.xml', n)}
        if used != sheet_parts:
            raise Hold('unreferenced worksheet')
        # Do not allow rich or escaped shared text to be flattened into an apparent literal.
        if 'xl/sharedStrings.xml' in names:
            strings = xml(z, 'xl/sharedStrings.xml')
            if len(strings) > 200000:
                raise Hold('shared string bound')
            for item in strings:
                if item.tag != S+'si' or len(item) != 1 or item[0].tag != S+'t':
                    raise Hold('unsupported rich shared text')
        for path in used:
            sheet = xml(z, path)
            if sheet.tag != S+'worksheet' or len(sheet.findall(S+'sheetData')) != 1:
                raise Hold('unsupported worksheet root')
            if sheet.find(S+'extLst') is not None:
                raise Hold('unsupported worksheet extensions')
            for row in sheet.findall(S+'sheetData/'+S+'row'):
                for cell in row.findall(S+'c'):
                    inline = cell.find(S+'is')
                    if inline is not None and (len(inline) != 1 or inline[0].tag != S+'t'):
                        raise Hold('unsupported rich inline text')
                    if len(cell.findall(S+'v')) > 1 or len(cell.findall(S+'f')) > 1 or len(cell.findall(S+'is')) > 1:
                        raise Hold('ambiguous cell encoding')
    inventory = inventory_xlsx(data)
    if sum(len(s['cells']) for s in inventory['sheets']) > 400000:
        raise Hold('inventory cell bound')
    return {'sourceFingerprint': hashlib.sha256(data).hexdigest(), 'inventory': inventory}


def main():
    try:
        data = sys.stdin.buffer.read(MAX_INPUT+1)
        result = extract_native(data)
        payload = json.dumps(result, ensure_ascii=True, separators=(',', ':')).encode('utf-8')
        if len(payload) > MAX_OUTPUT:
            raise Hold('output limit')
        sys.stdout.buffer.write(payload)
    except Exception:
        # Do not expose private paths, source text, or parser exception details in process logs.
        sys.stderr.write('Workbook held: unsupported or invalid native input.\n')
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
