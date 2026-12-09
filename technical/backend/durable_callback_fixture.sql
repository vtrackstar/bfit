-- Disposable local fixture only. Not a Supabase migration.
CREATE SCHEMA bfit_callback_fixture;
REVOKE ALL ON SCHEMA bfit_callback_fixture FROM PUBLIC;
CREATE TABLE bfit_callback_fixture.pending (
 state_digest text PRIMARY KEY CHECK(state_digest ~ '^[0-9a-f]{64}$'),
 browser_digest text NOT NULL UNIQUE CHECK(browser_digest ~ '^[0-9a-f]{64}$'),
 generation text NOT NULL CHECK(generation ~ '^[0-9a-f]{64}$'),
 kind text NOT NULL CHECK(kind IN ('create','sign-in','recover')),
 created bigint NOT NULL CHECK(created>=0),
 expires bigint NOT NULL CHECK(expires=created+300),
 phase text NOT NULL DEFAULT 'pending' CHECK(phase IN ('pending','exchanging'))
);
CREATE INDEX pending_expiry ON bfit_callback_fixture.pending(expires);
CREATE TABLE bfit_callback_fixture.rate (
 browser_digest text PRIMARY KEY CHECK(browser_digest ~ '^[0-9a-f]{64}$'),
 window_start bigint NOT NULL CHECK(window_start>=0),
 attempts integer NOT NULL CHECK(attempts BETWEEN 1 AND 3)
);
CREATE INDEX rate_expiry ON bfit_callback_fixture.rate(window_start);
REVOKE ALL ON ALL TABLES IN SCHEMA bfit_callback_fixture FROM PUBLIC;
