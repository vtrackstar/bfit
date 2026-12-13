"""Inert line-level review of selected calendar text; never creates executable doses."""
import re
from contextual_calendar import contextual_calendar, Hold


def inspect_text(raw, kind):
    if not isinstance(raw, str) or len(raw)>8192 or kind not in ('unresolved','rest-proposal','blank-or-whitespace'):
        raise Hold('bounded source text required')
    lines=raw.split('\n')
    if len(lines)>200:
        raise Hold('line limit')
    # Only an exact title / separator / body / separator layout supports a title proposal.
    framed=len(lines)>=4 and lines[1].strip()=='*' and lines[-1].strip()=='*' and bool(lines[0].strip())
    result=[]
    for n,line in enumerate(lines,1):
        t=line.strip(); tag='review-text'; proposal=None
        if not t: tag='blank'
        elif framed and n==1: tag='heading-proposal'
        elif framed and n in (2,len(lines)): tag='separator'
        elif kind=='rest-proposal' and len(lines)==1 and t.lower() in ('off','rest','rest day'): tag='rest-proposal'
        elif framed and re.fullmatch(r'[1-9]\d{0,2}\s*x\s*[1-9]\d{0,3}\s*m(?:\s*,\s*[1-9]\d{0,2}\s*x\s*[1-9]\d{0,3}\s*m)+',t,re.I):
            tag='distance-series-proposal'
            proposal={'groups':[{'count':int(a),'distance':int(b),'unit':'m'} for a,b in re.findall(r'(\d+)\s*x\s*(\d+)\s*m',t,re.I)]}
        elif framed and (m:=re.fullmatch(r'([1-9]\d{0,2})\s*x\s*\(\s*([1-9]\d{0,2})\s*x\s*fly\s*([1-9]\d{0,3})m\s*\)\s*w/\s*([1-9]\d{0,3})m\s+acceleration zone',t,re.I)):
            tag='nested-fly-proposal'
            proposal={'outerCount':int(m[1]),'innerCount':int(m[2]),'flyDistance':int(m[3]),'accelerationZone':int(m[4]),'unit':'m'}
        elif framed and (m:=re.fullmatch(r'([1-9]\d{0,2})\s*x\s*([1-9]\d{0,3})\s*sec\s+isometric circuit',t,re.I)):
            tag='circuit-dose-proposal'
            proposal={'count':int(m[1]),'statedSeconds':int(m[2]),'basis':None}
        result.append({'line':n,'raw':line,'kind':tag,'proposal':proposal,'reviewed':False})
    return result


def prescription_review(data, sheet_index, date_column, first_row, last_row, columns):
    source=contextual_calendar(data,sheet_index,date_column,first_row,last_row,columns,False)
    candidates={c['id']:c for c in source['draftInput']['manifest']['candidates']}
    output=[]
    for o in source['occurrences']:
        c=candidates[o['id']]
        if c['valueOrigin']!='literal' or 'hidden-source' in o['flags']:
            output.append({'id':o['id'],'address':o['address'],'lines':[],'state':'excluded'});continue
        lines=inspect_text(c['raw'],o['kind'])
        output.append({'id':o['id'],'address':o['address'],'proposedDate':o['proposedDate'],'phaseAnchor':o['phaseAnchor'],'microcycleAnchor':o['microcycleAnchor'],'flags':o['flags'],'lines':lines,'state':'review-required'})
    return {'status':'REVIEW_REQUIRED','authority':'none','sourceFingerprint':source['sourceFingerprint'],'coverage':source['coverage'],'entries':output,'assignmentAuthorized':False,'persistenceAuthorized':False}
