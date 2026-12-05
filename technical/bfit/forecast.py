"""Fictional weekly forecasting and expansion stress review; no live data or actions."""
from dataclasses import dataclass, asdict
from datetime import date,timedelta
from statistics import median,mean
from math import ceil
from contextlib import closing
import json
import sqlite3
from .core import ROOT
from .pricing import integer

@dataclass(frozen=True)
class Observation:
    start:str
    demand:int
    complete:bool=True
    comparable:bool=True
    shock:bool=False

def predict(history,method):
    if method=="naive": return float(history[-1])
    if method=="median4": return float(median(history[-4:]))
    if method=="mean8": return float(mean(history[-8:]))
    raise ValueError("unknown forecast model")

def forecast(weeks):
    """Four-week horizon, rolling-origin 4-step validation; no imputed shock weeks."""
    out=dict(environment="synthetic",forecast=None,auto_action=False)
    if len(weeks)<32:
        return out|{"status":"hold_insufficient_history"}
    try:
        dates=[date.fromisoformat(w.start) for w in weeks]
    except (ValueError,TypeError):
        return out|{"status":"hold_invalid_calendar"}
    if any(d.weekday()!=0 for d in dates) or any(b-a!=timedelta(days=7) for a,b in zip(dates,dates[1:])):
        return out|{"status":"hold_invalid_calendar"}
    if any(not integer(w.demand) or w.complete is not True for w in weeks):
        return out|{"status":"hold_incomplete_data"}
    def clean(ws): return all(w.comparable is True and w.shock is False for w in ws)
    if not clean(weeks[-8:]):
        return out|{"status":"hold_recent_shock_or_scope_change"}
    # Reserve final eight completed weeks for independent temporal validation.
    # Forecast all four horizons from each origin; overlapping origins are dependent.
    def errors(method,origins):
        residuals=[]
        for i in origins:
            train=weeks[i-8:i]; test=weeks[i:i+4]
            if clean(train) and clean(test):
                p=predict([w.demand for w in train],method)
                residuals.extend(w.demand-p for w in test)
        return residuals
    tune=range(8,len(weeks)-11)
    validation=range(len(weeks)-8,len(weeks)-3)
    methods=("naive","median4","mean8")
    tuning={m:errors(m,tune) for m in methods}
    if any(len(x)<32 for x in tuning.values()):
        return out|{"status":"hold_insufficient_clean_backtests"}
    scores={m:mean(abs(x) for x in e) for m,e in tuning.items()}
    selected=min(methods,key=lambda m:(scores[m],methods.index(m)))
    test=errors(selected,validation); naive=errors("naive",validation)
    if len(test)<16 or len(naive)!=len(test):
        return out|{"status":"hold_insufficient_holdout"}
    mae=mean(abs(x) for x in test);naive_mae=mean(abs(x) for x in naive)
    if mae>naive_mae:
        return out|{"status":"hold_model_worse_than_naive","validation_mae":mae,"naive_mae":naive_mae}
    # Empirical error envelope, NOT a calibrated probability interval.
    radius=max(abs(x) for x in test)
    point=predict([w.demand for w in weeks[-8:]],selected)
    if point<=0:
        return out|{"status":"hold_unestablished_demand"}
    if mae/point>.35:
        return out|{"status":"hold_forecast_error_too_high","validation_mae":mae}
    projections=[dict(start=(dates[-1]+timedelta(weeks=i)).isoformat(),
                      low=max(0,point-radius),base=point,high=point+radius) for i in range(1,5)]
    return out|dict(status="scenario_for_owner_review",forecast=projections,selected_model=selected,
                    tuning_mae=scores,validation_mae=mae,naive_mae=naive_mae,
                    holdout_residual_count=len(test),uncertainty="empirical_holdout_error_envelope_not_probability")

@dataclass(frozen=True)
class Economics:
    price_cents:int
    direct_cost_cents:int
    minutes_per_order:int
    # demand inputs represent orders, not visits or inquiries
    evidence_verified:bool=False

def workload_scenarios(projection,economics,available_minutes,existing_minutes):
    """One-time order scenario only. Existing subscriptions/credits reserved separately."""
    out=dict(environment="synthetic",scenarios=None,auto_action=False)
    if projection.get("status")!="scenario_for_owner_review" or economics.evidence_verified is not True:
        return out|{"status":"hold_unverified_forecast_or_economics"}
    e=economics
    if not integer(e.price_cents,1) or not integer(e.direct_cost_cents) or not integer(e.minutes_per_order,1):
        return out|{"status":"hold_invalid_unit_economics"}
    if len(available_minutes)!=4 or len(existing_minutes)!=4 or not all(integer(v) for v in (*available_minutes,*existing_minutes)):
        return out|{"status":"hold_invalid_capacity"}
    if any(x>y for x,y in zip(existing_minutes,available_minutes)):
        return out|{"status":"hold_existing_overcapacity"}
    rows=[]
    for i,w in enumerate(projection["forecast"]):
        slots=(available_minutes[i]-existing_minutes[i])//e.minutes_per_order
        for scenario in ("low","base","high"):
            demand=ceil(w[scenario]);served=min(demand,slots)
            rows.append(dict(week=i+1,scenario=scenario,requested=demand,served=served,
                deferred=demand-served,capacity_slots=slots,required_minutes=demand*e.minutes_per_order,
                gross_cents=served*e.price_cents,contribution_cents=served*(e.price_cents-e.direct_cost_cents)))
    with closing(sqlite3.connect(":memory:")) as db:
        db.row_factory=sqlite3.Row
        db.executescript((ROOT/"technical/sql/008_forecast.sql").read_text())
        db.executemany("INSERT INTO forecast_scenarios VALUES (?,?,?,?,?,?,?,?,?)",[tuple(r.values()) for r in rows])
        totals=[dict(r) for r in db.execute("SELECT * FROM forecast_totals ORDER BY scenario")]
    return out|dict(status="scenario_for_owner_review",scenarios=totals,weeks=rows)

def expansion_review(scenarios,*,sustained_pressure_verified=False,quality_verified=False,
                     alternatives_reviewed=False,incremental_fixed_cost_cents=None,
                     extra_minutes_per_week=None,cash_reserve_cents=None,reserve_required_cents=None,
                     incremental_unit_contribution_cents=None,incremental_minutes_per_order=None):
    """Evaluate extra capacity under low demand only; costs must include all incremental labor.
    Not a recommendation to hire; no action. Four-week planning, not a cash-flow model."""
    out=dict(environment="synthetic",auto_hire=False,auto_spend=False,auto_price_change=False)
    if scenarios.get("status")!="scenario_for_owner_review" or not all(v is True for v in
            (sustained_pressure_verified,quality_verified,alternatives_reviewed)):
        return out|{"status":"hold_unverified_sustained_pressure_or_alternatives"}
    vals=(incremental_fixed_cost_cents,extra_minutes_per_week,cash_reserve_cents,reserve_required_cents,
          incremental_unit_contribution_cents,incremental_minutes_per_order)
    if not all(integer(v) for v in vals) or not extra_minutes_per_week or not incremental_minutes_per_order:
        return out|{"status":"hold_missing_expansion_economics"}
    if cash_reserve_cents<reserve_required_cents:
        return out|{"status":"hold_cash_reserve"}
    slots=extra_minutes_per_week//incremental_minutes_per_order
    low=[r for r in scenarios["weeks"] if r["scenario"]=="low"]
    fulfilled=sum(min(slots,r["deferred"]) for r in low)
    gain=fulfilled*incremental_unit_contribution_cents-incremental_fixed_cost_cents
    return out|dict(status="expansion_candidate_for_owner_review" if gain>0 else "hold_no_conservative_gain",
                    low_case_incremental_orders=fulfilled,low_case_net_incremental_contribution_cents=gain)

def demo():
    start=date(2026,1,5)
    weeks=[Observation((start+timedelta(weeks=i)).isoformat(),24+i%4) for i in range(40)]
    normal=forecast(weeks)
    viral=forecast(weeks[:-1]+[Observation(weeks[-1].start,300,shock=True)])
    econ=Economics(3999,2500,45,True)
    scenarios=workload_scenarios(normal,econ,[1860]*4,[1045]*4)
    expansion=expansion_review(scenarios,sustained_pressure_verified=True,quality_verified=True,alternatives_reviewed=True,
        incremental_fixed_cost_cents=30000,extra_minutes_per_week=300,cash_reserve_cents=200000,
        reserve_required_cents=150000,incremental_unit_contribution_cents=1499,incremental_minutes_per_order=45)
    return dict(environment="synthetic",normal=normal,viral=viral,workload=scenarios,expansion=expansion,
                retention_forecast=None,lifetime_value=None,seasonal_model=None)

if __name__=="__main__":
    print(json.dumps(demo(),indent=2))
