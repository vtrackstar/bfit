"""Read-only monitoring report combining existing capacity and forecast policy.
No network calls, provider credentials, deployment, deletion or spending.
A caller must supply independently verified usage samples.
"""
from .capacity_policy import METRICS,assess
from .capacity_forecast import forecast

def report(samples,previous_database,now):
    samples=samples if isinstance(samples,dict) else {}
    metrics=[assess(name,samples.get(name),now) for name in METRICS]
    projection=forecast(samples.get("database_bytes"),previous_database,now)
    priority={"normal":0,"unknown":1,"warning":2,"action":3,"limit":4}
    worst=max((m["state"] for m in metrics),key=priority.get)
    # Unknown values remain explicitly visible even when another metric is worse.
    missing=[m["metric"] for m in metrics if m["state"]=="unknown"]
    forecast_alert=projection.get("projectedState") if projection["state"]=="estimate" else None
    review=worst!="normal" or projection["state"]=="unknown" or forecast_alert in ("warning","action","limit")
    return dict(status=worst,metrics=metrics,unknownMetrics=missing,
        storageForecast=projection,forecastAlert=forecast_alert,
        reviewRequired=review,allCurrentMeasurementsVerified=not missing,
        productionCapacityCertified=False,releaseAdmission=False,
        autoUpgrade=False,autoDelete=False,autoThrottle=False)
