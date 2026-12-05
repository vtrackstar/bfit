-- Synthetic price history and subscription price locks; no real records or provider calls.
PRAGMA foreign_keys=ON;
CREATE TABLE price_versions (
 service_key TEXT NOT NULL,
 version TEXT NOT NULL,
 effective_date TEXT NOT NULL,
 cents INTEGER NOT NULL CHECK(typeof(cents)='integer' AND cents>0),
 currency TEXT NOT NULL CHECK(currency='USD'),
 billing TEXT NOT NULL CHECK(billing IN('monthly','one_time')),
 PRIMARY KEY(service_key,version), UNIQUE(service_key,effective_date)
);
CREATE TRIGGER immutable_price_update BEFORE UPDATE ON price_versions BEGIN SELECT RAISE(ABORT,'price history immutable'); END;
CREATE TRIGGER immutable_price_delete BEFORE DELETE ON price_versions BEGIN SELECT RAISE(ABORT,'price history immutable'); END;
CREATE TABLE subscription_locks (
 subscription_id TEXT PRIMARY KEY CHECK(subscription_id LIKE 'SYN-%'),
 service_key TEXT NOT NULL,
 version TEXT NOT NULL,
 joined_date TEXT NOT NULL,
 FOREIGN KEY(service_key,version) REFERENCES price_versions(service_key,version)
);
CREATE TRIGGER monthly_only BEFORE INSERT ON subscription_locks
WHEN NOT EXISTS(SELECT 1 FROM price_versions p WHERE p.service_key=NEW.service_key AND p.version=NEW.version AND p.billing='monthly' AND p.effective_date<=NEW.joined_date)
BEGIN SELECT RAISE(ABORT,'invalid subscription price version'); END;
CREATE TRIGGER immutable_lock_update BEFORE UPDATE ON subscription_locks BEGIN SELECT RAISE(ABORT,'subscription price lock immutable'); END;
CREATE TRIGGER immutable_lock_delete BEFORE DELETE ON subscription_locks BEGIN SELECT RAISE(ABORT,'subscription price lock immutable'); END;
CREATE TABLE subscription_end (
 subscription_id TEXT PRIMARY KEY REFERENCES subscription_locks(subscription_id),
 ended_date TEXT NOT NULL
);
CREATE TRIGGER valid_end BEFORE INSERT ON subscription_end
WHEN NOT EXISTS(SELECT 1 FROM subscription_locks s WHERE s.subscription_id=NEW.subscription_id AND s.joined_date<=NEW.ended_date)
BEGIN SELECT RAISE(ABORT,'invalid end date'); END;
CREATE TRIGGER immutable_end_update BEFORE UPDATE ON subscription_end BEGIN SELECT RAISE(ABORT,'end event immutable'); END;
CREATE TRIGGER immutable_end_delete BEFORE DELETE ON subscription_end BEGIN SELECT RAISE(ABORT,'end event immutable'); END;
CREATE TABLE accepted_quotes (
 quote_id TEXT PRIMARY KEY CHECK(quote_id LIKE 'SYN-%'),
 service_key TEXT NOT NULL, version TEXT NOT NULL, accepted_date TEXT NOT NULL,
 FOREIGN KEY(service_key,version) REFERENCES price_versions(service_key,version)
);
CREATE TRIGGER valid_quote BEFORE INSERT ON accepted_quotes
WHEN NOT EXISTS(SELECT 1 FROM price_versions p WHERE p.service_key=NEW.service_key AND p.version=NEW.version AND p.billing='one_time' AND p.effective_date<=NEW.accepted_date)
BEGIN SELECT RAISE(ABORT,'invalid quote price version'); END;
CREATE TRIGGER immutable_quote_update BEFORE UPDATE ON accepted_quotes BEGIN SELECT RAISE(ABORT,'accepted quote immutable'); END;
CREATE TRIGGER immutable_quote_delete BEFORE DELETE ON accepted_quotes BEGIN SELECT RAISE(ABORT,'accepted quote immutable'); END;
CREATE VIEW locked_subscription_prices AS
SELECT s.subscription_id,s.service_key,s.version,s.joined_date,e.ended_date,p.cents,p.currency
FROM subscription_locks s JOIN price_versions p USING(service_key,version) LEFT JOIN subscription_end e USING(subscription_id);
CREATE VIEW locked_quote_prices AS
SELECT q.quote_id,q.service_key,q.version,q.accepted_date,p.cents,p.currency
FROM accepted_quotes q JOIN price_versions p USING(service_key,version);
