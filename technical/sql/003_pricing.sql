-- Disposable synthetic-only aggregate cohort store. Not a production database.
CREATE TABLE synthetic_demand_weeks (
 service_key TEXT NOT NULL, scope_version TEXT NOT NULL, price_cents INTEGER NOT NULL CHECK(price_cents>0),
 week_start TEXT NOT NULL, qualified_intents INTEGER CHECK(qualified_intents>=0),
 sellable_slots INTEGER CHECK(sellable_slots>=0),
 complete INTEGER NOT NULL CHECK(complete IN(0,1)),
 comparable INTEGER NOT NULL CHECK(comparable IN(0,1)),
 shock INTEGER NOT NULL CHECK(shock IN(0,1)),
 PRIMARY KEY(service_key,scope_version,price_cents,week_start)
);
CREATE TABLE synthetic_price_cohorts (
 service_key TEXT NOT NULL, scope_version TEXT NOT NULL, price_cents INTEGER NOT NULL CHECK(price_cents>0),
 cohort_id TEXT NOT NULL, weeks INTEGER NOT NULL CHECK(weeks>0),
 opportunities INTEGER NOT NULL CHECK(opportunities>0),
 conversions INTEGER NOT NULL CHECK(conversions BETWEEN 0 AND opportunities),
 unit_cost_cents INTEGER NOT NULL CHECK(unit_cost_cents>=0),
 comparable INTEGER NOT NULL CHECK(comparable IN(0,1)),
 uncensored INTEGER NOT NULL CHECK(uncensored IN(0,1)),
 mature INTEGER NOT NULL CHECK(mature IN(0,1)),
 PRIMARY KEY(service_key,scope_version,cohort_id)
);
CREATE VIEW synthetic_price_rates AS
SELECT *, 1.0*conversions/opportunities AS conversion_rate,
 price_cents-unit_cost_cents AS unit_contribution_cents FROM synthetic_price_cohorts;
