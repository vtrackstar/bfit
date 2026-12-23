"""Local, read-only synthetic BI report. No server, external assets, or real data."""
import argparse
import html
import json
from pathlib import Path
from . import optimizer, pricing, grandfathering, simulator, acquisition, forecast, finance, programming, cohort_value, universal_builder, advanced_bi, executive, decision_support
from .portfolio import inventory

def build():
    mix=optimizer.demo()
    prices=pricing.demo()
    protected=grandfathering.demo()
    stress=simulator.stress_report()
    executive_report=executive.build()
    executive_report['adapter']=executive.adapter_summary(decision_support.demo())
    return dict(environment="synthetic",production_enabled=False,executive=executive_report,
                actual_metrics={"actual_mrr_cents":None,"actual_conversion":None,"actual_profit_cents":None,
                                "actual_acquisition_cost_cents":None,"actual_retention":None},
                catalog_count=len(inventory()),optimization=mix,
                pricing={"viral":prices["viral"],"sustained":prices["sustained"]},
                grandfathering=protected,stress=stress,acquisition=acquisition.demo(),forecasting=forecast.demo(),finance=finance.demo(),programming=programming.demo(),cohort_value=cohort_value.demo(),universal_program=universal_builder.example(),advanced_bi=advanced_bi.demo(),
                notes=["Separate fictional scenarios; do not sum their revenues.",
                       "No customer data, no live connection, no automatic pricing or enrollment."])

def render(report):
    if report.get("environment")!="synthetic" or report.get("production_enabled") is not False or not isinstance(report.get("actual_metrics"),dict) or any(v is not None for v in report["actual_metrics"].values()):
        raise ValueError("Synthetic report only; actual records must stay in an authorized private workflow")
    esc=lambda v:html.escape(str(v))
    money=lambda cents:"Not measured" if cents is None else f"${cents/100:,.2f}"
    mix=report["optimization"]
    rows="".join("<tr>"+ "".join(f"<td>{esc(v)}</td>" for v in (r["key"],r["unit_basis"],r["selected_units"],
        r["weekly_minutes"],money(r["four_week_gross_cents"]),money(r["four_week_contribution_cents"])))+"</tr>" for r in mix["selection"])
    price=report["pricing"]["sustained"]["recommendation"]
    after=report["grandfathering"]["after"]
    stressrows="".join("<tr>"+ "".join(f"<td>{esc(v)}</td>" for v in (r["requested_orders"],"Burst" if r["peak"] else "Steady",
        "Guarded" if r["guarded"] else "Unrestricted",r["accepted_orders"],r["ending_backlog_minutes"]))+"</tr>" for r in report["stress"]["scenarios"])
    acq=report["acquisition"]
    acqrows="".join("<tr>"+ "".join(f"<td>{esc(v)}</td>" for v in (r["channel"],r["qualified"],r["acquired"],
        f'{r["conversion"]:.1%}',money(r["cash_cac_cents"]),
        "Not measured" if r["repeat_rate"] is None else f'{r["repeat_rate"]:.1%}'))+"</tr>" for r in acq["channels"])
    fc=report["forecasting"]
    fcrows="".join("<tr>"+ "".join(f"<td>{esc(v)}</td>" for v in (r["scenario"],r["requested"],r["served"],r["deferred"],money(r["gross_cents"]),money(r["contribution_cents"])))+"</tr>" for r in (fc["workload"]["scenarios"] or []))
    fin=report["finance"]
    finrows="".join("<tr>"+ "".join(f"<td>{esc(v)}</td>" for v in (r["name"],money(r["report"]["totals"]["gross_receipts"]),money(r["report"]["totals"]["ending_operating_cash"]),money(r["minimum_uncommitted_cash"])))+"</tr>" for r in fin["stress"]["scenarios"])
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BFit synthetic business intelligence</title>
<style>body{{font:16px/1.6 system-ui,sans-serif;color:#172334;background:#f5f7fa;margin:0}}main{{max-width:1120px;margin:auto;padding:24px}}section{{background:white;border:1px solid #dce2e9;border-radius:12px;padding:20px;margin:20px 0}}h1,h2{{line-height:1.2}}.notice{{border-left:4px solid #9a6700;padding:12px;background:#fff6dc}}.metrics{{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:16px}}.metric{{font-size:1.5rem;font-weight:bold;display:block}}table{{width:100%;border-collapse:collapse;text-align:left}}th,td{{padding:8px;border-bottom:1px solid #dce2e9}}th{{background:#eff3f7}}.scroll{{overflow-x:auto}}small{{color:#4a586b}}caption{{text-align:left;font-weight:600;padding:8px 0}}.scroll:focus-visible{{outline:3px solid #175b88;outline-offset:2px}}th[scope=row]{{background:#fff}}a{{color:#175b88}}td,th{{vertical-align:top}}.owner-grid{{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:12px}}.owner-tile{{border:1px solid #dce2e9;border-radius:10px;padding:12px;min-width:0}}.owner-tile h3{{font-size:1rem;margin:0 0 8px}}.owner-tile strong{{font-size:1.25rem}}.owner-tile p,.owner-note{{font-size:.9rem;color:#4a586b}}.owner-actions li{{margin:8px 0}}details.report-level{{background:white;border:1px solid #dce2e9;border-radius:12px;padding:16px;margin:16px 0;min-width:0}}summary{{cursor:pointer;font-weight:700;padding:8px 0;min-height:24px}}summary:focus-visible,a:focus-visible{{outline:3px solid #175b88;outline-offset:3px}}.level-note{{color:#4a586b;font-size:.9rem}}details.report-level section{{padding:14px}}@media(max-width:600px){{main{{padding:12px}}section{{padding:14px}}details.report-level{{padding:10px}}}}@media print{{details.report-level{{break-inside:auto}}}}</style></head>
<body><main><h1>BFit owner dashboard</h1><p class="notice"><strong>Synthetic demonstration only.</strong> Separate scenarios, not actual sales or forecasts. Do not add revenue across sections. No live pricing, checkout or customer action.</p>
<section id="owner-overview" aria-labelledby="owner-heading"><h2 id="owner-heading">Your business at a glance</h2><p>Start here. Review the essentials, then open the details only when you need them.</p><div class="owner-grid"><div class="owner-tile"><h3>Money coming in</h3><strong>Not measured</strong><p>Verified customer payments will appear after reconciliation.</p></div><div class="owner-tile"><h3>Money available to use</h3><strong>Not measured</strong><p>Bank cash after protected obligations and reserve transfers.</p></div><div class="owner-tile"><h3>Paying customers</h3><strong>Not measured</strong><p>Active paid accounts, not prospects or complimentary access.</p></div><div class="owner-tile"><h3>Your workload</h3><strong>Not measured</strong><p>Time committed to clients, support and running BFit.</p></div></div><h3>What needs your attention?</h3><ol class="owner-actions"><li><strong>Before the first real sale:</strong> use the existing order and inquiry process; check payment, terms, intake and delivery requirements.</li><li><strong>When a payment clears:</strong> match processor and independent bank evidence and record expenses and commitments. Do not count a payout as a second sale.</li><li><strong>Each week:</strong> review upcoming customer deadlines and the time you have available. Escalate anything that cannot be delivered safely.</li></ol><p class="owner-note">No actual records are loaded in this report. Missing data do not mean zero or a healthy business. The planning examples below cannot authorize spending, hiring, price changes or leaving employment.</p></section>
<details class="report-level" id="business-analysis"><summary>Business analysis — growth, cash and workload</summary><p class="level-note">Open for charts and scenario comparisons. All values are fictional, not current business performance.</p>
{executive.render(report['executive'])}
</details>
<details class="report-level" id="advanced-analysis"><summary>Advanced analytics — pricing, customers and forecasts</summary><p class="level-note">Optional detailed models and assumptions. No SQL or accounting knowledge is required to use the overview.</p>
<section><h2>Portfolio planning</h2><div class="metrics"><div>Incremental four-week gross<span class="metric">{money(mix["incremental_gross_cents"])}</span></div><div>Incremental contribution<span class="metric">{money(mix["incremental_contribution_cents"])}</span></div><div>Unused weekly minutes<span class="metric">{mix["unused_weekly_minutes"]}</span></div><div>Ongoing new coaching minutes/week<span class="metric">{mix["ongoing_weekly_minutes"]}</span></div></div><p>Best mix for these specific fictional limits and costs; existing commitments reserved first. No existing revenue included.</p><div class="scroll" tabindex="0" role="region" aria-label="Four-week service mix"><table><caption>Four-week service mix</caption><thead><tr><th scope="col">Service</th><th scope="col">Unit basis</th><th scope="col">Units</th><th scope="col">Weekly minutes</th><th scope="col">Four-week gross</th><th scope="col">Contribution</th></tr></thead><tbody>{rows}</tbody></table></div></section>
<section><h2>Pricing intelligence</h2><p>Viral scenario: {esc(report["pricing"]["viral"]["status"])}.</p><p>Sustained scenario: {esc(report["pricing"]["sustained"]["status"])}. Fictional candidate: {money(price["price_cents"] if price else None)}. Owner approval required; no price action.</p></section>
<section><h2>Grandfathered rates</h2><p>Separate fictional roster: {after["active_clients"]} clients; locked list MRR {money(after["locked_list_mrr_cents"])}. Actual billed MRR: not measured.</p></section>
<section><h2>Demand and backlog stress</h2><div class="scroll" tabindex="0" role="region" aria-label="Demand and backlog scenarios"><table><caption>Demand and backlog scenarios</caption><thead><tr><th scope="col">Demand</th><th scope="col">Arrival</th><th scope="col">Admission model</th><th scope="col">Accepted</th><th scope="col">Ending backlog minutes</th></tr></thead><tbody>{stressrows}</tbody></table></div></section>
<section><h2>Acquisition intelligence</h2><p>Separate fictional qualification cohort. First-touch descriptive attribution; not causal lift or subscription retention. Source alert: {esc(acq["spike"]["status"])}.</p><div class="scroll" tabindex="0" role="region" aria-label="Customer acquisition by channel"><table><caption>Customer acquisition by channel</caption><thead><tr><th scope="col">Channel</th><th scope="col">Qualified</th><th scope="col">Acquired</th><th scope="col">Conversion</th><th scope="col">Cash CAC</th><th scope="col">90-day repeat</th></tr></thead><tbody>{acqrows}</tbody></table></div></section>
<section><h2>Forecasting and expansion</h2><p>Separate fictional four-week one-time service scenarios. Model: {esc(fc["normal"].get("selected_model","not selected"))}; holdout MAE: {esc(fc["normal"].get("validation_mae","not measured"))}. Viral scenario: {esc(fc["viral"]["status"])}. Expansion review: {esc(fc["expansion"]["status"])}.</p><p>Empirical error envelope, not a probability interval. Do not add alternative scenarios together.</p><div class="scroll" tabindex="0" role="region" aria-label="Four-week forecasting alternatives"><table><caption>Four-week forecasting alternatives</caption><thead><tr><th scope="col">Scenario</th><th scope="col">Demand</th><th scope="col">Served</th><th scope="col">Deferred</th><th scope="col">Gross</th><th scope="col">Contribution</th></tr></thead><tbody>{fcrows}</tbody></table></div></section>
<section><h2>Financial intelligence</h2><p>Separate fictional six-month cash stress scenarios. Not accounting profit or a tax calculation. Transition discussion: {esc(fin["transition"]["status"])}. No employment decision.</p><div class="scroll" tabindex="0" role="region" aria-label="Six-month financial stress alternatives"><table><caption>Six-month financial stress alternatives</caption><thead><tr><th scope="col">Scenario</th><th scope="col">Gross receipts</th><th scope="col">Ending operating cash</th><th scope="col">Minimum uncommitted cash</th></tr></thead><tbody>{finrows}</tbody></table></div></section>
<section><h2>Programming intelligence</h2><p>Separate fictional coach-input example: {esc(report["programming"]["status"])}. No approved client plan, no automatic progression or delivery. Actual fulfillment savings not measured.</p></section>
<section><h2>Cohort and universal program readiness</h2><p>Separate fictional cohort contribution: {money(report["cohort_value"]["cohort"]["contribution_cents"])} over three observed months. Lifetime value unknown. Long-horizon capacity: {esc(report["cohort_value"]["capacity"]["status"])}. Universal programming: {esc(report["universal_program"]["status"])}; no approved prescription.</p></section>
<section><h2>Seasonality and marketing allocation</h2><p>Fictional seasonal benchmark: {esc(report["advanced_bi"]["seasonal"]["status"])}. Marketing scenario: {esc(report["advanced_bi"]["marketing"]["status"])}. Actual causal effects and seasonal patterns unknown; no spending or pricing actions.</p></section>
</details>
<details class="report-level" id="specialist-handoff"><summary>Accountant and technical handoff — records and verification</summary><p class="level-note">These are reference instructions, not an accountant portal or a permission system. Share only authorized private evidence with the appropriate specialist.</p><section><h2>Actual business data</h2><p>Not connected. Acquisition, conversion, actual revenue, retention and costs are unknown, not zero.</p><p>Catalog inventory: {report["catalog_count"]} intended offerings, not approved live sales.</p></section><section><h2>When to involve a specialist</h2><p><strong>Bookkeeper or accountant:</strong> unresolved payout or bank discrepancy, expense classification, sales tax, tax returns or reserve adequacy. Provide authorized statements, payment reconciliation and order records privately; do not ask the owner to interpret ledger codes.</p><p><strong>Technical specialist:</strong> repeated import or reconciliation failures, access issues, provider limits, backup or restore. Provide a sanitized issue description, version and reproducible evidence; no secrets or customer details in public issues.</p><p>Record the question, responsible person, evidence, decision and next review in the existing private decision log. The system calculates and explains; authorized people make and approve decisions.</p></section></details><small>Local prototype · no external scripts or customer data · see technical/BI.md for assumptions.</small></main></body></html>"""

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--html",type=Path,help="Optional local HTML output (synthetic only)")
    args=p.parse_args()
    report=build()
    if args.html:
        args.html.write_text(render(report),encoding="utf-8")
    else:
        print(json.dumps(report,indent=2))

if __name__=="__main__":
    main()
