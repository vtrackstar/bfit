"""Source-bound local review handoff; not a writer or semantic workout interpreter."""
from calendar_source import selected_calendar, draft_input, point, DAYS, Hold
from hierarchy_context import hierarchy_context
from layout_inventory import inventory_xlsx


def contextual_calendar(data, sheet_index, date_column, first_row, last_row, columns, scope_confirmed=False):
    if type(scope_confirmed) is not bool:
        raise Hold('invalid scope choice')
    source = selected_calendar(data, sheet_index, date_column, first_row, last_row)
    sheet = inventory_xlsx(data)['sheets'][sheet_index]
    at = {point(c['address']): c for c in sheet['cells']}
    if not isinstance(columns, dict) or set(columns) != {'phase', 'microcycle'}:
        raise Hold('explicit hierarchy mapping required')
    for role, col in columns.items():
        if type(col) is not int or not 1 <= col <= 16384:
            raise Hold('invalid hierarchy column')
        header = at.get((first_row-1, col), {})
        if header.get('kind') != 'literal' or str(header.get('value') or '').strip().lower() != role:
            raise Hold('hierarchy header mismatch')
        visibility = sheet['visibility']
        if any(a <= first_row-1 <= b for a,b in visibility['rows']) or any(a <= col <= b for a,b in visibility['columns']):
            raise Hold('hidden hierarchy header')
    context = hierarchy_context(sheet, columns, first_row, last_row)
    envelope = draft_input(data, sheet_index, date_column, first_row, last_row, scope_confirmed)
    if source['sourceFingerprint'] != envelope['inventory']['fingerprint']:
        raise Hold('source fingerprint mismatch')
    by_row = {r['row']: r for r in context['rows']}
    by_id = {c['id']: c for c in envelope['manifest']['candidates']}
    if len(by_id) != len(source['entries']):
        raise Hold('source accounting mismatch')
    occurrences = []
    for e in source['entries']:
        r,k = e['position']; ident = 'cell-'+e['address']
        candidate = by_id.get(ident)
        if not candidate or candidate['position'] != [r,k]:
            raise Hold('candidate coordinate mismatch')
        ctx = by_row[r]
        flags = list(candidate['criticalIssues'])
        for role in ('phase','microcycle'):
            flags.extend(role+'-'+f for f in ctx[role]['flags'])
        candidate['criticalIssues'] = sorted(set(flags))
        raw = candidate['raw']
        kind = 'blank-or-whitespace' if candidate['valueOrigin']=='literal' and not raw.strip() and 'hidden-source' not in e['flags'] else 'rest-proposal' if candidate['kind']=='instruction' else 'unresolved'
        occurrences.append({'id':ident,'address':e['address'],'proposedDate':e['proposedDate'],'dateReviewed':False,'phaseAnchor':ctx['phase']['anchor'],'microcycleAnchor':ctx['microcycle']['anchor'],'contextReviewed':False,'kind':kind,'flags':candidate['criticalIssues'],'assignmentAuthorized':False})
    # Incomplete and unknown context remain attached as review exceptions. No group or date approval.
    return {'status':'REVIEW_REQUIRED','authority':'none','sourceFingerprint':source['sourceFingerprint'],'coverage':source['coverage'],'weekDates':source['weekDates'],'hierarchy':context['rows'],'occurrences':occurrences,'draftInput':envelope,'requiresHorizonDecision':source['requiresHorizonDecision'],'assignmentAuthorized':False,'persistenceAuthorized':False}
