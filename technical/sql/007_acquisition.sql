-- Fictional, disposable only. No browser identity, PII or provider integration.
PRAGMA foreign_keys=ON;
CREATE TABLE prospects (
 prospect_id TEXT PRIMARY KEY CHECK(prospect_id LIKE 'SYN-%'),
 qualified_day TEXT NOT NULL
);
CREATE TABLE touches (
 touch_id TEXT PRIMARY KEY CHECK(touch_id LIKE 'SYN-%'),
 prospect_id TEXT NOT NULL REFERENCES prospects(prospect_id),
 day TEXT NOT NULL,
 channel TEXT NOT NULL CHECK(channel IN ('instagram','tiktok','search','referral','discord','direct','other')),
 campaign TEXT NOT NULL,
 resource TEXT NOT NULL
);
CREATE TABLE paid_orders (
 order_id TEXT PRIMARY KEY CHECK(order_id LIKE 'SYN-%'),
 payment_ref TEXT UNIQUE NOT NULL CHECK(payment_ref LIKE 'SYN-%'),
 prospect_id TEXT NOT NULL REFERENCES prospects(prospect_id),
 day TEXT NOT NULL,
 service_key TEXT NOT NULL,
 gross_cents INTEGER NOT NULL CHECK(typeof(gross_cents)='integer' AND gross_cents>0),
 refund_cents INTEGER NOT NULL CHECK(typeof(refund_cents)='integer' AND refund_cents BETWEEN 0 AND gross_cents),
 fee_cents INTEGER NOT NULL CHECK(typeof(fee_cents)='integer' AND fee_cents>=0)
);
CREATE TABLE cohort_costs (
 cohort_start TEXT NOT NULL, cohort_end TEXT NOT NULL, channel TEXT NOT NULL,
 cash_cost_cents INTEGER CHECK(cash_cost_cents IS NULL OR (typeof(cash_cost_cents)='integer' AND cash_cost_cents>=0)),
 content_minutes INTEGER CHECK(content_minutes IS NULL OR (typeof(content_minutes)='integer' AND content_minutes>=0)),
 matched INTEGER NOT NULL CHECK(matched IN(0,1)),
 PRIMARY KEY(cohort_start,cohort_end,channel)
);
CREATE VIEW attributed_prospects AS
WITH candidates AS (
 SELECT p.prospect_id,t.channel,t.campaign,t.resource,
 ROW_NUMBER() OVER(PARTITION BY p.prospect_id ORDER BY t.day,t.touch_id) AS rn
 FROM prospects p JOIN touches t USING(prospect_id)
 WHERE t.day BETWEEN date(p.qualified_day,'-30 days') AND p.qualified_day
)
SELECT p.prospect_id,p.qualified_day,COALESCE(c.channel,'unknown') channel,
 COALESCE(c.campaign,'unknown') campaign,COALESCE(c.resource,'unknown') resource
FROM prospects p LEFT JOIN candidates c ON p.prospect_id=c.prospect_id AND c.rn=1;
