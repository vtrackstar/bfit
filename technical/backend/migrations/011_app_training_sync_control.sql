-- Synthetic account synchronization controls; does not erase history or provider accounts.
CREATE TABLE bfit_synthetic.app_training_sync_control (
 tenant text NOT NULL CHECK(tenant ~ '^fixture-[a-z0-9-]{1,62}$'),
 owner_id text NOT NULL CHECK(owner_id ~ '^fixture-[a-z0-9-]{1,62}$'),
 state text NOT NULL CHECK(state IN ('paused','deletion-review')),
 revision bigint NOT NULL CHECK(revision>0),
 PRIMARY KEY(tenant,owner_id)
);
REVOKE ALL ON bfit_synthetic.app_training_sync_control FROM PUBLIC,bfit_fixture_reader;
