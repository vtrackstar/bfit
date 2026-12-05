-- Synthetic weekly shared capacity, one scenario per database.
CREATE TABLE capacity_weeks (
 week INTEGER PRIMARY KEY CHECK(week BETWEEN 1 AND 4),
 available_minutes INTEGER NOT NULL CHECK(available_minutes>=0),
 existing_minutes INTEGER NOT NULL CHECK(existing_minutes>=0)
);
CREATE TABLE capacity_reservations (
 service_key TEXT NOT NULL, week INTEGER NOT NULL REFERENCES capacity_weeks(week),
 new_units INTEGER NOT NULL CHECK(new_units>=0), reserved_minutes INTEGER NOT NULL CHECK(reserved_minutes>=0),
 recurring INTEGER NOT NULL CHECK(recurring IN(0,1)), PRIMARY KEY(service_key,week)
);
CREATE VIEW capacity_balance AS
SELECT w.week,w.available_minutes,w.existing_minutes,COALESCE(SUM(r.reserved_minutes),0) new_reserved_minutes,
 w.available_minutes-w.existing_minutes-COALESCE(SUM(r.reserved_minutes),0) remaining_minutes
FROM capacity_weeks w LEFT JOIN capacity_reservations r USING(week) GROUP BY w.week;
