PRAGMA foreign_keys=ON;
CREATE TABLE product_revisions(
 product_key TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision>0),
 model TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('proposed','review_ready','simulated_available','paused','retiring','retired')),
 terms_json TEXT NOT NULL, reason TEXT NOT NULL, digest TEXT NOT NULL,
 PRIMARY KEY(product_key,revision)
);
CREATE TABLE commitments(
 commitment_id TEXT PRIMARY KEY CHECK(commitment_id LIKE 'SYN-%'),
 product_key TEXT NOT NULL, revision INTEGER NOT NULL, units INTEGER NOT NULL CHECK(units>0),
 locked_terms_json TEXT NOT NULL,
 FOREIGN KEY(product_key,revision) REFERENCES product_revisions(product_key,revision)
);
CREATE TABLE resolutions(
 commitment_id TEXT PRIMARY KEY REFERENCES commitments(commitment_id),
 disposition TEXT NOT NULL CHECK(disposition IN ('fulfilled','refunded','contract_ended','released')),
 evidence_ref TEXT NOT NULL CHECK(evidence_ref LIKE 'SYN-%')
);
CREATE TRIGGER revision_immutable_u BEFORE UPDATE ON product_revisions BEGIN SELECT RAISE(ABORT,'append only'); END;
CREATE TRIGGER revision_immutable_d BEFORE DELETE ON product_revisions BEGIN SELECT RAISE(ABORT,'append only'); END;
CREATE TRIGGER commitment_immutable_u BEFORE UPDATE ON commitments BEGIN SELECT RAISE(ABORT,'append only'); END;
CREATE TRIGGER commitment_immutable_d BEFORE DELETE ON commitments BEGIN SELECT RAISE(ABORT,'append only'); END;
CREATE TRIGGER resolution_immutable_u BEFORE UPDATE ON resolutions BEGIN SELECT RAISE(ABORT,'append only'); END;
CREATE TRIGGER resolution_immutable_d BEFORE DELETE ON resolutions BEGIN SELECT RAISE(ABORT,'append only'); END;
