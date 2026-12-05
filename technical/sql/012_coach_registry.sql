CREATE TABLE decisions (
 decision_id TEXT NOT NULL CHECK(decision_id LIKE 'SYN-%'), version TEXT NOT NULL,
 population TEXT NOT NULL, quality TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN('provisional','fixture_approved','retired')),
 record_json TEXT NOT NULL, PRIMARY KEY(decision_id,version)
);
CREATE TRIGGER decision_update BEFORE UPDATE ON decisions BEGIN SELECT RAISE(ABORT,'immutable decision version'); END;
CREATE TRIGGER decision_delete BEFORE DELETE ON decisions BEGIN SELECT RAISE(ABORT,'immutable decision version'); END;
