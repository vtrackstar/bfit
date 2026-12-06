-- Runtime-only projection of the existing Excel ledger. No provider records are written.
CREATE TABLE ledger (
    row_number INTEGER PRIMARY KEY,
    order_id TEXT, buyer_id TEXT, service_id TEXT, payment_ref TEXT,
    verified INTEGER NOT NULL, paid_date TEXT, gross_cents INTEGER, refunds_cents INTEGER,
    fees_cents INTEGER, minutes INTEGER, intake_date TEXT, accepted_date TEXT,
    due_date TEXT, delivered_date TEXT, follow_up_date TEXT, status TEXT,
    credits_sold INTEGER, credits_used INTEGER, subscription_ref TEXT, period_end TEXT,
    billing_type TEXT, disputed INTEGER NOT NULL, direct_expenses_cents INTEGER
);

-- Optional single report date; the read-only report supplies this before querying.
CREATE TABLE report_cutoff (as_of TEXT NOT NULL);

CREATE VIEW reconciliation AS
WITH duplicate_orders AS (
    SELECT order_id FROM ledger WHERE order_id IS NOT NULL GROUP BY order_id HAVING COUNT(*) > 1
), duplicate_payments AS (
    SELECT payment_ref FROM ledger WHERE payment_ref IS NOT NULL GROUP BY payment_ref HAVING COUNT(*) > 1
)
SELECT l.*,
    CASE
        WHEN order_id IN (SELECT order_id FROM duplicate_orders) THEN 'Duplicate order ID'
        WHEN payment_ref IN (SELECT payment_ref FROM duplicate_payments) THEN 'Duplicate payment reference'
        WHEN order_id IS NULL OR service_id IS NULL THEN 'Missing order or service ID'
        WHEN verified = 0 THEN 'Payment review required'
        WHEN payment_ref IS NULL OR paid_date IS NULL OR gross_cents IS NULL OR gross_cents <= 0
            THEN 'Missing payment evidence'
        WHEN refunds_cents > gross_cents THEN 'Refund exceeds payment'
        WHEN paid_date > (SELECT MIN(as_of) FROM report_cutoff) THEN 'Payment date after report date'
    END AS payment_hold
FROM ledger l;

CREATE VIEW verified_orders AS
SELECT *,
       CASE WHEN refunds_cents IS NOT NULL AND fees_cents IS NOT NULL AND disputed = 0
            THEN gross_cents - refunds_cents - fees_cents END AS net_cents,
       CASE WHEN credits_sold > 0 AND credits_used BETWEEN 0 AND credits_sold THEN credits_sold - credits_used END AS available_credits
FROM reconciliation
WHERE payment_hold IS NULL;

CREATE VIEW receipt_rollup AS
SELECT SUBSTR(paid_date, 1, 7) AS collection_month, service_id,
       COUNT(*) AS verified_orders, SUM(gross_cents) AS gross_cents,
       SUM(refunds_cents) AS recorded_refunds_cents, SUM(fees_cents) AS recorded_fees_cents,
       SUM(net_cents) AS known_net_cents,
       CASE WHEN COUNT(net_cents) = COUNT(*) THEN SUM(net_cents) END AS complete_net_cents,
       COUNT(*) - COUNT(net_cents) AS incomplete_net_orders,
       SUM(CASE WHEN net_cents IS NOT NULL THEN direct_expenses_cents END) AS recorded_direct_expenses_cents,
       SUM(net_cents - direct_expenses_cents) AS known_contribution_cents,
       CASE WHEN COUNT(net_cents - direct_expenses_cents) = COUNT(*)
            THEN SUM(net_cents - direct_expenses_cents) END AS complete_contribution_cents,
       SUM(minutes) AS logged_minutes,
       COUNT(minutes) AS orders_with_logged_time,
       ROUND(60.0 * SUM(CASE WHEN minutes > 0 THEN net_cents END)
             / NULLIF(SUM(CASE WHEN net_cents IS NOT NULL AND minutes > 0 THEN minutes END), 0), 0)
         AS net_per_logged_hour_cents
FROM verified_orders
GROUP BY SUBSTR(paid_date, 1, 7), service_id;

CREATE VIEW returning_buyers AS
SELECT buyer_id, COUNT(DISTINCT order_id) AS orders, COUNT(DISTINCT service_id) AS services,
       MIN(paid_date) AS first_payment_date, MAX(paid_date) AS last_payment_date
FROM verified_orders
WHERE buyer_id IS NOT NULL AND disputed = 0 AND refunds_cents < gross_cents
GROUP BY buyer_id;

CREATE TABLE provider_payments (
    payment_ref TEXT NOT NULL, service_id TEXT NOT NULL, gross_cents INTEGER NOT NULL,
    currency TEXT NOT NULL, status TEXT NOT NULL, livemode INTEGER NOT NULL, paid_at TEXT
);
CREATE TABLE questionnaire_responses (
    response_id TEXT NOT NULL, order_id TEXT NOT NULL, buyer_id TEXT NOT NULL,
    service_id TEXT NOT NULL
);

CREATE VIEW payment_comparison AS
WITH evidence AS (
    SELECT payment_ref, COUNT(*) AS copies, MIN(service_id) AS service_id,
           MIN(gross_cents) AS gross_cents, MIN(currency) AS currency,
           MIN(status) AS status, MIN(livemode) AS livemode
    FROM provider_payments GROUP BY payment_ref
)
SELECT l.row_number,
       CASE WHEN e.payment_ref IS NULL THEN 'Payment reference absent from export'
            WHEN e.copies <> 1 THEN 'Duplicate provider payment reference'
            WHEN e.livemode <> 1 OR e.status <> 'paid' OR e.currency <> 'usd' THEN 'Provider payment is unverified'
            WHEN e.service_id <> l.service_id OR e.gross_cents <> l.gross_cents THEN 'Provider service or amount mismatch'
            ELSE 'Matched' END AS result
FROM verified_orders l LEFT JOIN evidence e USING(payment_ref);

CREATE VIEW unlinked_provider_payments AS
SELECT p.payment_ref, COUNT(*) AS copies,
       CASE WHEN COUNT(*) = 1 THEN MIN(p.service_id) END AS service_id,
       CASE WHEN COUNT(*) > 1 THEN 'Review duplicate Stripe evidence'
            ELSE 'Check paid order before recording it' END AS action
FROM provider_payments p
WHERE NOT EXISTS (SELECT 1 FROM ledger l WHERE l.payment_ref = p.payment_ref)
GROUP BY p.payment_ref
HAVING COUNT(CASE WHEN p.livemode = 1 AND p.status = 'paid' AND p.currency = 'usd' THEN 1 END) > 0;

CREATE VIEW questionnaire_comparison AS
WITH candidates AS (
    SELECT v.row_number, COUNT(r.response_id) AS responses,
        SUM(CASE WHEN r.buyer_id = v.buyer_id AND r.service_id = v.service_id
                  AND (SELECT COUNT(*) FROM questionnaire_responses x WHERE x.response_id = r.response_id) = 1
                 THEN 1 ELSE 0 END) AS matched
    FROM verified_orders v LEFT JOIN questionnaire_responses r USING(order_id)
    WHERE v.billing_type IS NULL OR v.billing_type <> 'Monthly'
    GROUP BY v.row_number
)
SELECT row_number,
       CASE WHEN responses = 0 THEN 'No matching response reference'
            WHEN responses <> 1 THEN 'Multiple responses require review'
            WHEN matched <> 1 THEN 'Response identity or service mismatch'
            ELSE 'Matched' END AS result
FROM candidates;

CREATE VIEW unlinked_questionnaire_responses AS
WITH response_counts AS (
    SELECT response_id, COUNT(*) AS copies FROM questionnaire_responses GROUP BY response_id
), order_counts AS (
    SELECT order_id, COUNT(*) AS copies FROM questionnaire_responses GROUP BY order_id
)
SELECT DISTINCT r.response_id, r.order_id,
       CASE WHEN rc.copies > 1 THEN 'Review duplicate response reference'
            WHEN oc.copies > 1 THEN 'Review multiple responses for order'
            ELSE 'Find the order before linking the response' END AS action
FROM questionnaire_responses r
JOIN response_counts rc USING(response_id)
JOIN order_counts oc USING(order_id)
WHERE NOT EXISTS (SELECT 1 FROM ledger l WHERE l.order_id = r.order_id);

-- Start with verified workbook orders and add the independent export results.
-- The caller decides whether an export covers the reported period.
CREATE VIEW fulfillment_evidence AS
SELECT v.*, p.result AS provider_result, q.result AS questionnaire_result,
       CASE WHEN v.billing_type = 'Monthly' OR v.subscription_ref IS NOT NULL THEN 'Coaching'
            WHEN v.billing_type = 'Pack' OR v.credits_sold IS NOT NULL THEN 'Video review'
            ELSE 'Program or other one-time order' END AS work_type,
       CASE WHEN v.status IN ('Refunded','Cancelled') OR v.refunds_cents = v.gross_cents THEN 1
            ELSE 0 END AS closed,
       CASE WHEN (v.billing_type = 'Pack' OR v.credits_sold IS NOT NULL) AND (v.available_credits IS NULL OR v.available_credits > 0) THEN 1
            WHEN v.available_credits > 0 OR (v.delivered_date IS NULL AND COALESCE(v.status,'') <> 'Delivered')
            THEN 1 ELSE 0 END AS undelivered
FROM verified_orders v
LEFT JOIN payment_comparison p USING(row_number)
LEFT JOIN questionnaire_comparison q USING(row_number);

-- The independent match also proves there is exactly one payment export row.
CREATE VIEW questionnaire_reminder_evidence AS
SELECT f.row_number, f.service_id, f.due_date, f.paid_date, p.paid_at
FROM fulfillment_evidence f
JOIN provider_payments p USING(payment_ref)
WHERE f.provider_result = 'Matched'
  AND f.questionnaire_result = 'No matching response reference'
  AND f.billing_type = 'One-time' AND f.work_type = 'Program or other one-time order'
  AND f.status = 'Paid' AND f.refunds_cents = 0 AND f.disputed = 0
  AND f.buyer_id IS NOT NULL
  AND f.intake_date IS NULL AND f.accepted_date IS NULL AND f.delivered_date IS NULL
  AND f.follow_up_date IS NULL;
