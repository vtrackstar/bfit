"""Read-only worksheet visibility inventory for an already bounded, safely parsed OOXML root."""
S = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'


def worksheet_visibility(root):
    def flag(value):
        if value in (None, '0', 'false'):
            return False
        if value in ('1', 'true'):
            return True
        raise ValueError('invalid visibility flag')

    def integer(value, maximum):
        if not isinstance(value, str) or not value.isascii() or not value.isdecimal() or len(value) > 7:
            raise ValueError('invalid visibility coordinate')
        n = int(value)
        if not 1 <= n <= maximum:
            raise ValueError('visibility coordinate out of bounds')
        return n

    def coalesce(ranges):
        result = []
        for a, b in sorted(ranges):
            if result and a <= result[-1][1] + 1:
                result[-1][1] = max(result[-1][1], b)
            else:
                result.append([a, b])
        return result

    if root.tag != S + 'worksheet':
        raise ValueError('worksheet root required')
    formats = root.findall(S + 'sheetFormatPr')
    if len(formats) > 1 or any(flag(f.get('zeroHeight')) for f in formats):
        raise ValueError('default hidden rows require explicit review')
    data = root.findall(S + 'sheetData')
    if len(data) != 1:
        raise ValueError('sheet data missing or ambiguous')
    rows = []
    seen = set()
    for row in data[0].findall(S + 'row'):
        r = integer(row.get('r'), 1048576)
        if r in seen:
            raise ValueError('duplicate row declaration')
        seen.add(r)
        if len(seen) > 200000:
            raise ValueError('row limit')
        if flag(row.get('hidden')):
            rows.append((r, r))
    cols = []
    for c in root.findall(S + 'cols/' + S + 'col'):
        a, b = integer(c.get('min'), 16384), integer(c.get('max'), 16384)
        if a > b:
            raise ValueError('reversed column range')
        cols.append((a, b, flag(c.get('hidden'))))
        if len(cols) > 5000:
            raise ValueError('column declaration limit')
    cols.sort()
    if any(a <= previous[1] for previous, (a, b, h) in zip(cols, cols[1:])):
        raise ValueError('overlapping column visibility declarations')
    rows = coalesce(rows)
    columns = coalesce((a, b) for a, b, h in cols if h)
    if len(rows) > 5000 or len(columns) > 5000:
        raise ValueError('visibility range limit')
    return {'complete': True, 'rows': rows, 'columns': columns}
