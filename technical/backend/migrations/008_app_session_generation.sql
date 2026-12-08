-- One active synthetic generation; only explicit operator initialization/rotation may change it.
CREATE TABLE bfit_synthetic.app_session_generation (
 singleton boolean PRIMARY KEY CHECK (singleton),
 generation text NOT NULL CHECK (generation ~ '^[a-f0-9]{64}$')
);
REVOKE ALL ON bfit_synthetic.app_session_generation FROM PUBLIC,bfit_fixture_reader;
