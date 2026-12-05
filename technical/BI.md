# BFit business intelligence and service mix — synthetic foundation
Run python -m technical.bfit.dashboard --html /tmp/bfit-synthetic.html (or omit --html for JSON). Open local file in browser. No live data, external scripts, hosted app or secrets. Dashboard reuses separate synthetic demand, pricing, grandfathering and portfolio scenarios: never add their revenue. Actual business metrics remain null until private verified integration. No paid dependencies. Do not publish customer reports via GitHub Pages.
 
Optimizer is exact bounded integer dynamic programming for this restricted model: identical weekly allocations of standalone orders, all new coaching starts at beginning of week one, full ongoing retention, one monthly subscription charge over four modeled weeks; use minimum remaining weekly time across four weeks, reserve existing commitments first, all review credits at purchase, demand caps and minimum service availability explicit. Unit cost includes direct labor/fees/tax assumptions; acquisition cost separate; subtract both, no double counting. Objective maximizes incremental four-week contribution, tie-break lower weekly time then deterministic service ordering. Not whole-business profit, actual cash schedule, long-run LTV, price optimization, or global optimum outside this restricted model. No existing revenue included; existing clients never repriced or removed. Price input from catalog, coaching snapshots need private reconciliation. New price recommendations from pricing engine not automatically used. Require owner-approved price and refreshed demand/cost before alternate price scenarios. No customer enrollment or action.
 
Example uses 31 weekly service hours, 1045 minutes existing obligations, demand and cost assumptions for four illustrative services. All catalog services supported when explicit workload, demand and costs are supplied. Do not infer missing service data or assume 36 are live. Minimum allocation constraints can protect accessibility/service mix. Future optimization: staged start dates, stochastic time and demand, long-horizon recurring capacity, service substitution, quality/outcomes, mixed cohorts and actual cost/retention, owner priorities, daily SLA calendar, observed demand bounds. Review alternative solutions and sensitivity before making decisions. Actual private BI integration requires source-of-truth field mapping, deduped acquisition cohorts, net receipts/MRR reconciliation, privacy, role-based access, approved analytics events, metric data dictionary and verified test/restore. No tracking scripts or forms changes here.

## Acquisition intelligence
See ACQUISITION.md. Descriptive synthetic channel/campaign/resource cohorts, matched cash CAC, content time, mature repeat purchases and source-spike alerts. No actual tracking or causal marketing attribution.

## Forecasting and expansion readiness
See FORECAST.md. Backtested synthetic short-horizon forecasts, separate capacity-limited scenarios, and conservative expansion gates. Actual predictive metrics, seasonal patterns and LTV remain unknown.

## Financial intelligence
See FINANCE.md. Synthetic cash-flow reconciliation, reserve and draw distinction, stress scenarios and employment-transition discussion gates. Actual profit, tax and personal finances remain unknown.

## Cohort value and long-horizon capacity
See cohort_value.py and CONSOLIDATED_CLOSEOUT.md. Finite-horizon fictional cohort contribution and nested retention, no extrapolated lifetime value or churn assumption to release capacity.

## Seasonal and marketing scenario benchmarks
See advanced_bi.py: synthetic annual seasonal-naive benchmark with temporal holdout, and bounded marketing allocation with independently verified incremental assumptions. No causal claim, spending or actual forecast.
