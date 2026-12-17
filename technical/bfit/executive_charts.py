"""Offline synthetic charts; exact values remain in adjacent executive tables."""
from html import escape


def dollars(cents):
    return ('-' if cents < 0 else '') + f'${abs(cents)/100:,.0f}'


def bars(title, rows, *, reference=None):
    """Signed horizontal bars with one common zero and numeric scale; None is missing."""
    if not rows or any(v is not None and type(v) is not int for _, v in rows):
        raise ValueError('invalid chart values')
    if reference is not None and type(reference) is not int:
        raise ValueError('invalid reference')
    vals=[v for _,v in rows if v is not None]+([reference] if reference is not None else [])+[0]
    lo=min(vals); hi=max(vals)
    if hi==lo: hi=lo+1
    pos=lambda n: 100*(n-lo)/(hi-lo)
    zero=pos(0)
    parts=[]
    for label,v in rows:
        detail='Not available' if v is None else dollars(v)
        track=''
        if v is not None:
            left=min(zero,pos(v)); width=abs(pos(v)-zero)
            track=f'<span class="ec-bar {"ec-negative" if v<0 else ""}" style="left:{left:.4f}%;width:{width:.4f}%"></span>'
        mark='' if reference is None else f'<span class="ec-reference" style="left:{pos(reference):.4f}%"></span>'
        parts.append(f'<div class="ec-row"><span>{escape(str(label))}</span><strong>{detail}</strong><div class="ec-track" aria-hidden="true"><span class="ec-zero" style="left:{zero:.4f}%"></span>{track}{mark}</div></div>')
    ref='' if reference is None else f' · Dashed line: {dollars(reference)} reference'
    return '<figure class="ec-chart"><figcaption>'+escape(title)+'</figcaption>'+''.join(parts)+f'<p class="ec-note">Common scale: {dollars(lo)} to {dollars(hi)} · Zero marked{ref}. Exact values in table below.</p></figure>'


def trend(rows):
    """Six scenario small multiples, fixed common y-scale and direct labels."""
    if not rows or any(len(r['year_ends'])!=5 or any(type(v) is not int or v<0 for v in r['year_ends']) for r in rows):
        raise ValueError('invalid trend series')
    target=1500000
    top=max([target]+[v for r in rows for v in r['year_ends']])
    top=((top+499999)//500000)*500000
    y=lambda v: 92-72*v/top
    panels=[]
    for r in rows:
        coords=' '.join(f'{16+i*52},{y(v):.2f}' for i,v in enumerate(r['year_ends']))
        desc=', '.join(f'Year {i+1}: {dollars(v)}' for i,v in enumerate(r['year_ends']))
        label=escape(str(r['name']))
        panels.append(f'<div class="ec-panel"><strong>{label}</strong><svg viewBox="0 0 240 112" role="img" aria-label="{escape(desc,quote=True)}"><line x1="16" y1="92" x2="224" y2="92" stroke="#94a3b8"/><line x1="16" y1="{y(target):.2f}" x2="224" y2="{y(target):.2f}" stroke="#9a6700" stroke-dasharray="4 3"/><polyline points="{coords}" fill="none" stroke="#176b75" stroke-width="3" stroke-linejoin="round"/>'+''.join(f'<circle cx="{16+i*52}" cy="{y(v):.2f}" r="3" fill="#176b75"/>' for i,v in enumerate(r['year_ends']))+f'<text x="16" y="106" font-size="10">Y1</text><text x="211" y="106" font-size="10">Y5</text></svg><span>{dollars(r["year_ends"][0])} → {dollars(r["year_ends"][-1])}/mo</span></div>')
    return '<figure class="ec-chart"><figcaption>Five-year end-of-year monthly revenue</figcaption><div class="ec-panels">'+''.join(panels)+f'</div><p class="ec-note">All panels share $0–{dollars(top)} scale. Dashed line: $15,000 monthly target. Separate conditional scenarios, not forecasts. Exact values below.</p></figure>'


STYLE='''<style>.ec-chart{margin:18px 0;padding:16px;border:1px solid #dce2e9;border-radius:10px;min-width:0}.ec-chart figcaption{font-weight:700;margin-bottom:12px}.ec-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 12px;margin:10px 0}.ec-track{grid-column:1/-1;position:relative;height:14px;background:#edf1f5;border-radius:3px;overflow:hidden}.ec-bar,.ec-zero,.ec-reference{position:absolute;top:0;bottom:0}.ec-bar{background:#176b75}.ec-negative{background:#9b3434}.ec-zero{border-left:1px solid #475569;z-index:1}.ec-reference{border-left:2px dashed #9a6700;z-index:2}.ec-note{font-size:.85rem;color:#4a586b}.ec-panels{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));gap:12px}.ec-panel{min-width:0;border:1px solid #dce2e9;border-radius:8px;padding:10px}.ec-panel svg{display:block;width:100%;height:auto}.ec-panel span{font-size:.9rem}</style>'''
