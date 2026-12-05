-- One scenario per ephemeral database, synthetic only.
CREATE TABLE scenario_weeks (
 week INTEGER PRIMARY KEY CHECK(week BETWEEN 1 AND 4),
 program_demand INTEGER NOT NULL, pack_demand INTEGER NOT NULL,
 accepted_programs INTEGER NOT NULL, accepted_packs INTEGER NOT NULL,
 deferred_programs INTEGER NOT NULL, deferred_packs INTEGER NOT NULL,
 completed_programs INTEGER NOT NULL, redeemed_credits INTEGER NOT NULL,
 outstanding_programs INTEGER NOT NULL, outstanding_credits INTEGER NOT NULL,
 backlog_minutes INTEGER NOT NULL, capacity_minutes INTEGER NOT NULL,
 coaching_minutes INTEGER NOT NULL, coaching_shortfall_minutes INTEGER NOT NULL,
 offered_minutes INTEGER NOT NULL, worked_minutes INTEGER NOT NULL,
 coaching_cash_cents INTEGER NOT NULL, program_gross_cents INTEGER NOT NULL,
 review_gross_cents INTEGER NOT NULL, gross_cents INTEGER NOT NULL,
 fee_cents INTEGER NOT NULL, refund_cents INTEGER NOT NULL, net_receipts_cents INTEGER NOT NULL
);
CREATE VIEW scenario_summary AS
SELECT SUM(program_demand+pack_demand) requested_orders,
 SUM(accepted_programs+accepted_packs) accepted_orders,
 SUM(deferred_programs+deferred_packs) deferred_orders,
 SUM(accepted_programs) accepted_programs, SUM(accepted_packs) accepted_packs,
 SUM(completed_programs) completed_programs, SUM(redeemed_credits) redeemed_credits,
 SUM(gross_cents) gross_cents, SUM(coaching_cash_cents) coaching_cash_cents,
 SUM(program_gross_cents) program_gross_cents, SUM(review_gross_cents) review_gross_cents,
 SUM(fee_cents) fee_cents, SUM(refund_cents) refund_cents, SUM(net_receipts_cents) net_receipts_cents,
 SUM(worked_minutes) worked_minutes, SUM(capacity_minutes) capacity_minutes,
 SUM(coaching_shortfall_minutes) coaching_shortfall_minutes,
 MAX(backlog_minutes) peak_backlog_minutes,
 (SELECT outstanding_programs FROM scenario_weeks ORDER BY week DESC LIMIT 1) ending_programs,
 (SELECT outstanding_credits FROM scenario_weeks ORDER BY week DESC LIMIT 1) ending_credits,
 (SELECT backlog_minutes FROM scenario_weeks ORDER BY week DESC LIMIT 1) ending_backlog_minutes
FROM scenario_weeks;
