CREATE TABLE mix_results (
 service_key TEXT PRIMARY KEY,
 selected_units INTEGER NOT NULL,
 weekly_minutes INTEGER NOT NULL,
 four_week_gross_cents INTEGER NOT NULL,
 four_week_contribution_cents INTEGER NOT NULL,
 ongoing_weekly_minutes INTEGER NOT NULL,
 unit_basis TEXT NOT NULL
);
CREATE VIEW mix_totals AS
SELECT COALESCE(SUM(weekly_minutes),0) weekly_minutes,
 COALESCE(SUM(four_week_gross_cents),0) incremental_gross_cents,
 COALESCE(SUM(four_week_contribution_cents),0) incremental_contribution_cents,
 COALESCE(SUM(ongoing_weekly_minutes),0) ongoing_weekly_minutes
FROM mix_results;
