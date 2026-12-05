-- Scenario rows are mutually exclusive; never sum across low/base/high.
CREATE TABLE forecast_scenarios (
 week INTEGER NOT NULL CHECK(week BETWEEN 1 AND 4),
 scenario TEXT NOT NULL CHECK(scenario IN('low','base','high')),
 requested INTEGER NOT NULL CHECK(requested>=0),
 served INTEGER NOT NULL CHECK(served BETWEEN 0 AND requested),
 deferred INTEGER NOT NULL CHECK(deferred=requested-served),
 capacity_slots INTEGER NOT NULL CHECK(capacity_slots>=served),
 required_minutes INTEGER NOT NULL CHECK(required_minutes>=0),
 gross_cents INTEGER NOT NULL CHECK(gross_cents>=0),
 contribution_cents INTEGER NOT NULL,
 PRIMARY KEY(week,scenario)
);
CREATE VIEW forecast_totals AS SELECT scenario,SUM(requested) requested,SUM(served) served,
 SUM(deferred) deferred,SUM(required_minutes) required_minutes,SUM(gross_cents) gross_cents,
 SUM(contribution_cents) contribution_cents FROM forecast_scenarios GROUP BY scenario;
