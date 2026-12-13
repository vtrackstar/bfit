"""Research: discover repeated horizontal week bands without assigning athletes or workouts."""
import re

LIMIT = 200_000


def point(a):
    m = re.fullmatch(r'([A-Z]{1,3})([1-9][0-9]{0,6})', a)
    if not m:
        raise ValueError('cell address')
    c = 0
    for x in m[1]:
        c = c * 26 + ord(x) - 64
    r = int(m[2])
    if c > 16384 or r > 1048576:
        raise ValueError('cell bounds')
    return c, r


def week_grid(sheet):
    cells, refs = sheet['cells'], sheet['merges']
    if len(cells) > LIMIT or len(refs) > 5000:
        raise ValueError('sheet bounds')
    at, row_weeks, merges, covered = {}, {}, {}, set()
    for cell in cells:
        a = cell['address']
        c, r = point(a)
        if a in at:
            raise ValueError('duplicate address')
        at[a] = cell
        if cell['kind'] == 'literal' and cell.get('type') in ('s', 'inlineStr', 'str'):
            m = re.fullmatch(r'week\s+([1-9]\d{0,2})', str(cell.get('value', '')).strip(), re.I)
            if m:
                row_weeks.setdefault(r, []).append((c, a, int(m[1])))
    area = 0
    for ref in refs:
        a, b = ref.split(':')
        c, r = point(a)
        d, s = point(b)
        if c > d or r > s:
            raise ValueError('reversed merge')
        area += (d-c+1)*(s-r+1)
        if area > LIMIT:
            raise ValueError('merge bounds')
        for i in range(c, d+1):
            for j in range(r, s+1):
                if (i, j) in covered:
                    raise ValueError('overlapping merges')
                covered.add((i, j))
        merges[a] = (c, r, d, s, ref)
    bands, issues = [], []
    # A lone label in a vertical calendar is not a horizontal grid.
    for r, labels in sorted(row_weeks.items()):
        if len(labels) < 2:
            continue
        row_bands = []
        for c, a, week in sorted(labels):
            rect = merges.get(a, (c, r, c, r, a))
            # An immediately preceding merged title may span multiple week groups.
            # Retain it only as a source reference, never infer its training meaning.
            parents = [p for p, m in merges.items()
                       if m[3] == r-1 and m[0] <= c and m[2] >= rect[2]
                       and m[2]-m[0] > rect[2]-c
                       and at.get(p, {}).get('kind') == 'literal'
                       and at.get(p, {}).get('value') not in (None, '')]
            parent = parents[0] if len(parents) == 1 else None
            flags = []
            if len(parents) > 1:
                flags.append('ambiguous parent')
            if a not in merges:
                flags.append('unmerged week extent unknown')
            if parent is None:
                flags.append('section context unresolved')
            # Nested header merges on the row immediately after the week band.
            children = [p for p, m in sorted(merges.items(), key=lambda x: x[1][:2])
                        if m[1] == rect[3]+1 and c <= m[0] <= m[2] <= rect[2]
                        and at.get(p, {}).get('kind') == 'literal'
                        and at.get(p, {}).get('value') not in (None, '')]
            row_bands.append({'week': week, 'anchor': a, 'range': rect[4],
                              'parent': parent, 'child_headers': children, 'flags': flags})
        seen = set()
        for band in row_bands:
            key = (band['parent'], band['week'])
            if key in seen:
                band['flags'].append('repeated week in same unresolved/explicit scope')
            seen.add(key)
            if band['flags']:
                issues.append({'anchor': band['anchor'], 'flags': band['flags']})
            bands.append(band)
    if not bands:
        issues.append({'flags': ['no supported horizontal week axis']})
    if sheet.get('state') != 'visible':
        issues.append({'flags': ['hidden sheet']})
    return {'authority': 'none', 'disposition': 'HOLD' if issues else 'REVIEW_REQUIRED',
            'bands': bands, 'issues': issues}
