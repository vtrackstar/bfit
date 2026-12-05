-- Synthetic append-only plan snapshots; no real training records.
PRAGMA foreign_keys=ON;
CREATE TABLE plan_versions (
 case_id TEXT NOT NULL CHECK(case_id LIKE 'SYN-%'), plan_version TEXT NOT NULL,
 intake_version TEXT NOT NULL, population TEXT NOT NULL, goal TEXT NOT NULL, phase TEXT,
 weeks INTEGER NOT NULL CHECK(weeks BETWEEN 1 AND 52), library_schema TEXT NOT NULL,
 fingerprint TEXT NOT NULL, PRIMARY KEY(case_id,plan_version)
);
CREATE TABLE exposure_rows (
 case_id TEXT NOT NULL, plan_version TEXT NOT NULL, exposure_key TEXT NOT NULL,
 week INTEGER NOT NULL CHECK(week>=1), day INTEGER NOT NULL CHECK(day BETWEEN 1 AND 7),
 measure TEXT NOT NULL, unit TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0),
 role TEXT NOT NULL CHECK(role IN('develop','maintain','practice')), context TEXT NOT NULL,
 source TEXT NOT NULL CHECK(source IN('planned','external')), exercise_id TEXT, catalog_hash TEXT, decision_ref TEXT NOT NULL,
 PRIMARY KEY(case_id,plan_version,exposure_key),
 FOREIGN KEY(case_id,plan_version) REFERENCES plan_versions(case_id,plan_version)
);
CREATE TABLE actual_rows (
 case_id TEXT NOT NULL, plan_version TEXT NOT NULL, exposure_key TEXT NOT NULL,
 amount INTEGER NOT NULL CHECK(amount>=0), status TEXT NOT NULL CHECK(status IN('completed','partial','missed')),
 context TEXT NOT NULL, effort TEXT NOT NULL, recovery TEXT NOT NULL, safety TEXT NOT NULL,
 PRIMARY KEY(case_id,plan_version,exposure_key),
 FOREIGN KEY(case_id,plan_version,exposure_key) REFERENCES exposure_rows(case_id,plan_version,exposure_key)
);
CREATE TRIGGER actual_planned_only BEFORE INSERT ON actual_rows WHEN NOT EXISTS(
 SELECT 1 FROM exposure_rows e WHERE e.case_id=NEW.case_id AND e.plan_version=NEW.plan_version AND e.exposure_key=NEW.exposure_key AND e.source='planned')
BEGIN SELECT RAISE(ABORT,'actual requires planned exposure'); END;
CREATE TRIGGER plan_immutable_update BEFORE UPDATE ON plan_versions BEGIN SELECT RAISE(ABORT,'immutable plan'); END;
CREATE TRIGGER plan_immutable_delete BEFORE DELETE ON plan_versions BEGIN SELECT RAISE(ABORT,'immutable plan'); END;
CREATE TRIGGER exposure_immutable_update BEFORE UPDATE ON exposure_rows BEGIN SELECT RAISE(ABORT,'immutable exposure'); END;
CREATE TRIGGER exposure_immutable_delete BEFORE DELETE ON exposure_rows BEGIN SELECT RAISE(ABORT,'immutable exposure'); END;
CREATE TRIGGER actual_immutable_update BEFORE UPDATE ON actual_rows BEGIN SELECT RAISE(ABORT,'immutable actual'); END;
CREATE TRIGGER actual_immutable_delete BEFORE DELETE ON actual_rows BEGIN SELECT RAISE(ABORT,'immutable actual'); END;
CREATE VIEW weekly_workload AS
SELECT e.case_id,e.plan_version,e.week,e.measure,e.unit,e.context,e.role,
 SUM(CASE WHEN e.source='planned' THEN e.amount ELSE 0 END) planned_amount,
 SUM(CASE WHEN e.source='external' THEN e.amount ELSE 0 END) external_reported_amount,
 SUM(CASE WHEN e.source='planned' THEN 1 ELSE 0 END) planned_rows,
 SUM(CASE WHEN e.source='planned' AND a.amount IS NULL THEN 1 ELSE 0 END) unlogged_rows,
 SUM(CASE WHEN a.context=e.context THEN a.amount END) comparable_logged_actual,
 SUM(CASE WHEN a.context<>e.context THEN 1 ELSE 0 END) noncomparable_actual_rows
FROM exposure_rows e LEFT JOIN actual_rows a USING(case_id,plan_version,exposure_key)
GROUP BY e.case_id,e.plan_version,e.week,e.measure,e.unit,e.context,e.role;
