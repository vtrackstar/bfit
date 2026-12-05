"""Owner-configured, illustrative infrastructure economics. No vendor price quotes."""
from technical.bfit.ingestion import number
def review(*,monthly_cost_cents,saved_minutes_per_month,hour_value_cents,clean_weeks,measured_bottleneck,quality_verified,budget_verified):
    if not all(number(x) for x in (monthly_cost_cents,saved_minutes_per_month,hour_value_cents,clean_weeks)):
        return {"status":"hold_invalid_assumptions","auto_purchase":False}
    value=saved_minutes_per_month*hour_value_cents//60
    ready=clean_weeks>=8 and all(x is True for x in (measured_bottleneck,quality_verified,budget_verified)) and value>monthly_cost_cents
    return dict(status="upgrade_for_owner_review" if ready else "hold_or_continue_current_stack",monthly_cost_cents=monthly_cost_cents,
        estimated_time_value_cents=value,estimated_net_time_value_cents=value-monthly_cost_cents,auto_purchase=False)
