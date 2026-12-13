"""Local synthetic executive report extension; never publish real business data."""
from html import escape
from . import executive_charts
from . import integrated, long_horizon, mix_review, sustainability, operational_evidence


def build():
    annual = {k: integrated.simulate(v, synthetic=True) for k,v in integrated.examples().items()}
    long = {p.name: long_horizon.simulate(p, synthetic=True) for p in long_horizon.examples()}
    mix = mix_review.demo()
    cash = sustainability.demo()
    return dict(environment='synthetic', actual_metrics=None, auto_action=False, operational=operational_evidence.demo(),
                annual=[dict(name=k, revenue=r['annual_revenue'], receipts=r['annual_receipts'],
                             ending_cash=r['months'][-1]['closing_cash'], economic=r['annual_economic'],
                             peak_minutes=r['peak_minutes'], capacity_breach=r['first_capacity_breach'],
                             reserve_breach=r['first_reserve_breach']) for k,r in annual.items()],
                long=[dict(name=k, year_ends=[r['months'][i]['revenue'] for i in (11,23,35,47,59)],
                           transition=r['transition'], target=r['first_target'], status=r['status']) for k,r in long.items()],
                mix=[dict(name=k, feasible=r['feasible'], best=r['best'], targets=r['targets']) for k,r in mix.items()],
                cash=[dict(name=k, minimum=r['minimum_uncommitted_cash'], shortfall=r['reserve_shortfall'],
                           first_breach=r['first_floor_breach']) for k,r in cash.items() if k.startswith('cash_')])


def adapter_summary(results):
    """Summarize the actual cross-model demo, not its independent component totals."""
    out=[]
    for name,r in results.items():
        if r['environment']!='synthetic' or r['auto_action'] is not False:
            raise ValueError('synthetic results only')
        rows=r['months']
        if len(rows)!=12 or r['annual_revenue']!=sum(x['revenue'] for x in rows) or r['annual_receipts']!=sum(x['receipts'] for x in rows):
            raise ValueError('scenario totals do not reconcile')
        out.append(dict(name=name,revenue=r['annual_revenue'],receipts=r['annual_receipts'],
                        minimum=r['minimum_free_cash'],economic=r['annual_economic'],
                        flags=tuple(r['flags']),status=r['status']))
    return out


def render(report):
    if report.get('environment')!='synthetic' or report.get('actual_metrics') is not None or report.get('auto_action') is not False:
        raise ValueError('synthetic report only')
    def money(x): return 'Not available' if x is None else ('-' if x<0 else '')+f'${abs(x)/100:,.2f}'
    def month(x): return 'None in scenario' if x is None else ('Opening' if x==0 else f'Month {x}')
    def table(caption, headers, rows):
        head=''.join(f'<th scope="col">{escape(str(h))}</th>' for h in headers)
        body=''.join('<tr>'+''.join(f'<{tag}{scope}>{escape(str(v))}</{tag}>' for j,v in enumerate(row) for tag,scope in [('th',' scope="row"') if j==0 else ('td','')])+'</tr>' for row in rows)
        return f'<div class="scroll" tabindex="0" role="region" aria-label="{escape(caption,quote=True)}"><table><caption>{escape(caption)}</caption><thead><tr>{head}</tr></thead><tbody>{body}</tbody></table></div>'
    annual=table('Independent 12-month scenarios; no owner withdrawals in the examples',('Scenario','Gross service value','Cleared receipts','Ending cash','Economic result','Peak hours','Capacity breach','Reserve breach'),[(r['name'],money(r['revenue']),money(r['receipts']),money(r['ending_cash']),money(r['economic']),f"{r['peak_minutes']/60:.1f}",month(r['capacity_breach']),month(r['reserve_breach'])) for r in report['annual']])
    long=table('Independent 60-month scenarios; gross value in final month of each year',('Scenario','Year 1','Year 2','Year 3','Year 4','Year 5','Transition (modeled)','First $15k month'),[(r['name'],*[money(x) for x in r['year_ends']],month(r['transition']),month(r['target'])) for r in report['long']])
    mix=table('Mature-month comparison; no acquisition or onboarding calendar',('Scenario','Feasible mixes','Best gross value','Stress economic surplus','Stress hours','Least-time $15k candidate'),[(r['name'],r['feasible'],money(r['best']['revenue']) if r['best'] else 'No feasible mix',money(r['best']['stress_economic']) if r['best'] else 'Not available',f"{r['best']['stress_minutes']/60:.1f}" if r['best'] else 'Not available',money(r['targets']['1500000']['revenue']) if r['targets']['1500000'] else 'Not feasible') for r in report['mix']])
    cash=table('Independent dated 13-week liquidity examples, not the above scenarios',('Scenario','Minimum uncommitted cash','Reserve shortfall','First breach'),[(r['name'],money(r['minimum']),money(r['shortfall']),r['first_breach'] or 'None in scenario') for r in report['cash']])
    operational=''
    if 'operational' in report:
        o=report['operational']; c=o['cash']
        if o['environment']!='synthetic' or o['actual_metrics'] is not None or o['auto_action'] is not False or o['production_qualified'] is not False:
            raise ValueError('synthetic operational evidence only')
        operational='<h3>Daily liquidity and continuity evidence</h3><p>Independent fictional calendar; daily closing balances can reveal breaches hidden at week end.</p>'+table('Daily versus weekly liquidity',('Measure','Result'),[('Reserve floor',money(c['floor'])),('Minimum daily free cash',money(c['minimum_daily'])),('Minimum weekly free cash',money(c['minimum_weekly'])),('First daily breach',c['first_daily'] or 'None in scenario'),('First weekly breach',c['first_weekly'] or 'None in scenario'),('Review status',c['status'])])+table('Continuity tabletop — missing evidence remains on hold',('Incident','Status','Missing evidence'),[(r['incident'],r['status'],', '.join(r['missing'])) for r in o['tabletop']])+table('Isolated SQLite restore — not production recovery',('Measure','Result'),[('Clean restore',o['restore']['status']),('Restored records',o['restore']['restored_records']),('Post-backup records not restored',o['restore']['post_backup_records_not_restored']),('Corrupt backup',o['corrupt']['status']),('Production RTO/RPO','Not measured')])
    cross='' 
    if 'adapter' in report:
        cross=table('Cross-model adapter: 12-month reconciled scenario',('Scenario','Gross value','Receipts','Economic result','Minimum free cash','Status','Review flags'),[(r['name'],money(r['revenue']),money(r['receipts']),money(r['economic']),money(r['minimum']),r['status'],', '.join(r['flags']) or 'None in scenario') for r in report['adapter']])
    charts=executive_charts
    annual_chart=charts.bars('Annual economic result after modeled owner labor',[(r['name'],r['economic']) for r in report['annual']])
    mix_chart=charts.bars('Best feasible mature-month gross value',[(r['name'],r['best']['revenue'] if r['best'] else None) for r in report['mix']],reference=1500000)
    cash_chart=charts.bars('Minimum uncommitted cash in separate 13-week examples',[(r['name'],r['minimum']) for r in report['cash']],reference=600000)
    return charts.STYLE+'<section id="executive"><h2>Executive sustainability and growth</h2><p class="notice"><strong>Planning laboratory — synthetic only.</strong> Actual revenue, cash, demand, support time and retention are unknown. Independent scenarios use different assumptions and horizons; never add their results. No hiring, pricing, school admission or employment decision is authorized.</p><p><a href="#executive-annual">Annual scenarios</a> · <a href="#executive-long">Five-year scenarios</a> · <a href="#executive-mix">Portfolio choices</a> · <a href="#executive-cash">Liquidity</a></p><h3 id="executive-annual">Annual operating outlook</h3>'+annual_chart+annual+'<h3 id="executive-long">Long-term transition sensitivity</h3><p>Personal reserve readiness is hypothetical; only the accelerated main case assumes it. Dates are relative scenario months, not forecasts.</p>'+charts.trend(report['long'])+long+'<h3 id="executive-mix">Portfolio and workload</h3>'+mix_chart+mix+'<h3 id="executive-cash">Cash resilience</h3>'+cash_chart+cash+operational+cross+'<p>See technical/BI.md and the business sustainability standard for assumptions and model boundaries. Real financial and athlete data are not loaded. A missing milestone does not mean zero revenue or a failed actual business.</p></section>'
