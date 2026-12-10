"""Read-only database growth forecast; no production capacity certification."""
from datetime import datetime,timedelta
from decimal import Decimal,ROUND_CEILING
from .capacity_policy import assess,METRICS

def forecast(current,previous,now,*,horizon_days=30):
    result=dict(state="unknown",reason=None,forecastBytes=None,daysToWarning=None,daysToAction=None,daysToLimit=None,autoUpgrade=False,autoDelete=False,releaseAdmission=False)
    def unknown(reason):
        return dict(result,reason=reason)
    if type(horizon_days) is not int or not 1<=horizon_days<=90:
        return unknown("invalid horizon")
    if assess("database_bytes",current,now)["state"]=="unknown":
        return unknown("current verified sample required")
    if not isinstance(previous,dict):
        return unknown("historical sample required")
    try:
        a,b=current["observed_at"],previous["observed_at"]
        if not isinstance(b,datetime) or b.tzinfo is None:
            return unknown("historical timezone required")
        # Validate the older sample at its own observation time, not today.
        if assess("database_bytes",previous,b)["state"]=="unknown":
            return unknown("invalid historical sample")
        # Require matching, explicitly identified measurement source and project.
        for k in ("project_id","source_id"):
            if not isinstance(current.get(k),str) or not current[k].strip() or current[k]!=previous.get(k):
                return unknown("measurement identity mismatch")
        elapsed=Decimal(str((a-b).total_seconds()))/86400
        if not Decimal(7)<=elapsed<=Decimal(90):
            return unknown("require 7–90 days of comparable observations")
        growth=Decimal(current["usage"]-previous["usage"])/elapsed
        if growth<0:
            return unknown("declining usage; inspect retention or measurement changes")
        limit=Decimal(current["limit"]);usage=Decimal(current["usage"])
        projected=usage+growth*horizon_days
        def ceil(x):return int(x.to_integral_value(rounding=ROUND_CEILING))
        def days(threshold):
            remaining=limit*threshold-usage
            return 0 if remaining<=0 else ceil(remaining/growth) if growth>0 else None
        projected_bytes=ceil(projected)
        projected_state=assess("database_bytes",dict(current,usage=projected_bytes),now)["state"]
        return dict(result,state="estimate",reason="linear extrapolation, not guaranteed capacity",currentState=assess("database_bytes",current,now)["state"],projectedState=projected_state,forecastBytes=projected_bytes,horizonDays=horizon_days,observedDays=float(elapsed),growthBytesPerDay=float(growth),daysToWarning=days(Decimal(".70")),daysToAction=days(Decimal(".85")),daysToLimit=days(Decimal(1)))
    except (KeyError,TypeError,ValueError,OverflowError,ArithmeticError):
        return unknown("invalid comparable measurements")
