-- Synthetic only: stock values never summed across months.
CREATE TABLE finance_months (
 month TEXT PRIMARY KEY, recurring_receipts INTEGER NOT NULL, one_time_receipts INTEGER NOT NULL,
 gross_receipts INTEGER NOT NULL, net_receipts INTEGER NOT NULL, refunds INTEGER NOT NULL, fees INTEGER NOT NULL,
 operating_cash_costs INTEGER NOT NULL, other_cash_costs INTEGER NOT NULL,
 pre_tax_reserve_cash_surplus INTEGER NOT NULL, tax_reserve_transfer INTEGER NOT NULL,
 owner_draw INTEGER NOT NULL, available_before_draw INTEGER NOT NULL, cash_change INTEGER NOT NULL,
 ending_operating_cash INTEGER NOT NULL, obligation_reserve INTEGER NOT NULL, uncommitted_cash INTEGER NOT NULL
);
CREATE VIEW finance_totals AS SELECT SUM(recurring_receipts) recurring_receipts,SUM(one_time_receipts) one_time_receipts,
 SUM(gross_receipts) gross_receipts,SUM(net_receipts) net_receipts,
 SUM(pre_tax_reserve_cash_surplus) pre_tax_reserve_cash_surplus,
 SUM(tax_reserve_transfer) tax_reserve_transfer,SUM(owner_draw) owner_draw,SUM(cash_change) cash_change,
 (SELECT ending_operating_cash FROM finance_months ORDER BY month DESC LIMIT 1) ending_operating_cash,
 (SELECT uncommitted_cash FROM finance_months ORDER BY month DESC LIMIT 1) ending_uncommitted_cash,
 MIN(uncommitted_cash) minimum_uncommitted_cash FROM finance_months;
