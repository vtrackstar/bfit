-- Synthetic plan bookkeeping only, not clinical or dose validation.
PRAGMA foreign_keys=ON;
CREATE TABLE dose_budget (
 exercise_id TEXT PRIMARY KEY, weekly_ceiling INTEGER NOT NULL CHECK(weekly_ceiling>=0),
 existing_direct_sets INTEGER NOT NULL CHECK(existing_direct_sets BETWEEN 0 AND weekly_ceiling)
);
CREATE TABLE session_dose (
 day INTEGER NOT NULL CHECK(day BETWEEN 1 AND 7),
 exercise_id TEXT NOT NULL REFERENCES dose_budget(exercise_id),
 sets INTEGER NOT NULL CHECK(sets>0), seconds INTEGER NOT NULL CHECK(seconds>0),
 PRIMARY KEY(day,exercise_id)
);
CREATE VIEW dose_summary AS SELECT b.exercise_id,b.weekly_ceiling,b.existing_direct_sets,
 COALESCE(SUM(s.sets),0) planned_sets FROM dose_budget b LEFT JOIN session_dose s USING(exercise_id) GROUP BY b.exercise_id;
