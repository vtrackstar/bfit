-- Persistent consent revision; never implicitly resume a deletion review.
ALTER TABLE bfit_synthetic.app_training_sync_control DROP CONSTRAINT app_training_sync_control_state_check;
ALTER TABLE bfit_synthetic.app_training_sync_control ADD CHECK(state IN ('paused','deletion-review','not-paused'));
