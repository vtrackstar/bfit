-- Disposable PostgreSQL 17 rehearsal ONLY. Never apply to hosted/provider DB.
BEGIN;
CREATE ROLE bf_fixture_data NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
CREATE ROLE bf_fixture_policy NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
CREATE ROLE bf_fixture_reader NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
CREATE ROLE bf_fixture_coach LOGIN PASSWORD 'local-test-only' NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
CREATE ROLE bf_fixture_athlete LOGIN PASSWORD 'local-test-only' NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
CREATE ROLE bf_fixture_paid LOGIN PASSWORD 'local-test-only' NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
CREATE SCHEMA bf_coach_rehearsal;
REVOKE ALL ON SCHEMA bf_coach_rehearsal FROM PUBLIC;
GRANT USAGE ON SCHEMA bf_coach_rehearsal TO bf_fixture_data,bf_fixture_policy,bf_fixture_reader,bf_fixture_coach,bf_fixture_athlete,bf_fixture_paid;
SET LOCAL search_path=bf_coach_rehearsal,pg_catalog;
CREATE TABLE account(actor name PRIMARY KEY, active boolean NOT NULL, epoch integer NOT NULL, paid boolean NOT NULL);
CREATE TABLE login_session(login name PRIMARY KEY, actor name NOT NULL REFERENCES account, epoch integer NOT NULL, active boolean NOT NULL, expires timestamptz NOT NULL);
CREATE TABLE workspace(id text PRIMARY KEY, tenant text NOT NULL, kind text NOT NULL CHECK(kind IN('individual','team')), active boolean NOT NULL);
CREATE TABLE membership(workspace text REFERENCES workspace, actor name REFERENCES account, role text NOT NULL CHECK(role IN('coach','client','athlete')), epoch integer NOT NULL, active boolean NOT NULL, PRIMARY KEY(workspace,actor,role));
CREATE TABLE occurrence(workspace text REFERENCES workspace, id text, active boolean NOT NULL, PRIMARY KEY(workspace,id));
CREATE TABLE resource_grant(workspace text, actor name, subject name, occurrence text, action text CHECK(action IN('view-assignment','view-performance','export-performance')), actor_epoch integer NOT NULL, subject_epoch integer NOT NULL, active boolean NOT NULL, expires timestamptz NOT NULL, PRIMARY KEY(workspace,actor,subject,occurrence,action));
CREATE TABLE training(tenant text NOT NULL, workspace text NOT NULL, occurrence text NOT NULL, subject name NOT NULL, action text NOT NULL CHECK(action IN('view-assignment','view-performance')), payload jsonb NOT NULL, PRIMARY KEY(workspace,occurrence,subject,action));
ALTER TABLE training OWNER TO bf_fixture_data;
REVOKE ALL ON ALL TABLES IN SCHEMA bf_coach_rehearsal FROM PUBLIC;
GRANT SELECT ON account,login_session,workspace,membership,occurrence,resource_grant TO bf_fixture_policy;
GRANT SELECT ON training TO bf_fixture_reader;
-- Login principal is server-established session_user, not a client-controlled
-- GUC, supplied actor, role label, billing, or historical consent receipt.
CREATE FUNCTION permitted(t text,w text,o text,s name,a text,m text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT EXISTS (
 SELECT 1 FROM bf_coach_rehearsal.login_session l
 JOIN bf_coach_rehearsal.account ac ON ac.actor=l.actor
 JOIN bf_coach_rehearsal.workspace ws ON ws.id=w
 JOIN bf_coach_rehearsal.occurrence oc ON oc.workspace=ws.id AND oc.id=o
 JOIN bf_coach_rehearsal.membership mm ON mm.workspace=ws.id AND mm.actor=l.actor AND mm.role=CASE WHEN m='team' THEN 'coach' ELSE m END
 WHERE l.login=session_user AND l.active AND ac.active AND l.epoch=ac.epoch
 AND l.expires>statement_timestamp() AND ws.active AND ws.tenant=t AND oc.active AND mm.active AND mm.epoch>0
 AND m IN ('athlete','client','coach','team') AND (m<>'team' OR ws.kind='team')
 AND a IN('view-assignment','view-performance','export-performance')
 AND (
 (m IN('athlete','client') AND l.actor=s)
 OR (m IN('coach','team') AND EXISTS (
 SELECT 1 FROM bf_coach_rehearsal.resource_grant g
 JOIN bf_coach_rehearsal.membership target ON target.workspace=g.workspace AND target.actor=g.subject AND target.role IN('athlete','client')
 JOIN bf_coach_rehearsal.account subject_account ON subject_account.actor=g.subject
 WHERE g.workspace=w AND g.occurrence=o AND g.actor=l.actor AND g.subject=s AND g.action=a
 AND g.active AND g.expires>statement_timestamp() AND g.actor_epoch=mm.epoch
 AND target.active AND target.epoch>0 AND g.subject_epoch=target.epoch AND subject_account.active
 AND 1=(SELECT count(*) FROM bf_coach_rehearsal.membership tm WHERE tm.workspace=w AND tm.actor=s AND tm.role IN('athlete','client') AND tm.active)
 )))
 );
$$;
ALTER FUNCTION permitted(text,text,text,name,text,text) OWNER TO bf_fixture_policy;
REVOKE ALL ON FUNCTION permitted(text,text,text,name,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION permitted(text,text,text,name,text,text) TO bf_fixture_reader;
ALTER TABLE training ENABLE ROW LEVEL SECURITY;
ALTER TABLE training FORCE ROW LEVEL SECURITY;
CREATE POLICY scoped_read ON training FOR SELECT TO bf_fixture_reader USING (
 bf_coach_rehearsal.permitted(tenant,workspace,occurrence,subject,action,'athlete')
 OR bf_coach_rehearsal.permitted(tenant,workspace,occurrence,subject,action,'client')
 OR bf_coach_rehearsal.permitted(tenant,workspace,occurrence,subject,action,'coach')
);
CREATE FUNCTION read_training(w text,o text,s name,a text,m text) RETURNS SETOF jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT r.payload FROM bf_coach_rehearsal.training r
 WHERE r.workspace=w AND r.occurrence=o AND r.subject=s AND r.action=a
 AND bf_coach_rehearsal.permitted(r.tenant,r.workspace,r.occurrence,r.subject,r.action,m);
$$;
ALTER FUNCTION read_training(text,text,name,text,text) OWNER TO bf_fixture_reader;
REVOKE ALL ON FUNCTION read_training(text,text,name,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION read_training(text,text,name,text,text) TO bf_fixture_coach,bf_fixture_athlete,bf_fixture_paid;
-- Separate export permission in addition to existing row-level performance
-- access. No saved export payload or reusable link in this rehearsal.
CREATE FUNCTION export_performance(w text,o text,s name,m text) RETURNS SETOF jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT r.payload FROM bf_coach_rehearsal.training r
 WHERE r.workspace=w AND r.occurrence=o AND r.subject=s AND r.action='view-performance'
 AND bf_coach_rehearsal.permitted(r.tenant,r.workspace,r.occurrence,r.subject,r.action,m)
 AND bf_coach_rehearsal.permitted(r.tenant,r.workspace,r.occurrence,r.subject,'export-performance',m);
$$;
ALTER FUNCTION export_performance(text,text,name,text) OWNER TO bf_fixture_reader;
REVOKE ALL ON FUNCTION export_performance(text,text,name,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION export_performance(text,text,name,text) TO bf_fixture_coach,bf_fixture_athlete,bf_fixture_paid;
-- Test-only broad SELECT: deliberately omits function-level scope filters to
-- demonstrate that RLS itself still limits the actual restricted reader.
CREATE FUNCTION probe_rls() RETURNS bigint LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT count(*) FROM bf_coach_rehearsal.training;
$$;
ALTER FUNCTION probe_rls() OWNER TO bf_fixture_reader;
REVOKE ALL ON FUNCTION probe_rls() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION probe_rls() TO bf_fixture_coach,bf_fixture_athlete,bf_fixture_paid;
INSERT INTO account VALUES ('bf_fixture_coach',true,1,false),('bf_fixture_athlete',true,1,false),('bf_fixture_paid',true,1,true),('fixture-other-athlete',true,1,false);
INSERT INTO login_session SELECT actor,actor,epoch,true,statement_timestamp()+interval '1 hour' FROM account WHERE actor IN('bf_fixture_coach','bf_fixture_athlete','bf_fixture_paid');
INSERT INTO workspace VALUES ('team-a','tenant-a','team',true),('team-b','tenant-b','team',true);
INSERT INTO membership VALUES ('team-a','bf_fixture_coach','coach',1,true),('team-a','bf_fixture_athlete','athlete',1,true),('team-a','fixture-other-athlete','athlete',1,true),('team-b','bf_fixture_coach','coach',1,true),('team-b','bf_fixture_athlete','athlete',1,true);
INSERT INTO occurrence VALUES ('team-a','day-1',true),('team-a','day-2',true),('team-b','day-1',true);
INSERT INTO training VALUES
 ('tenant-a','team-a','day-1','bf_fixture_athlete','view-assignment','{"sets":2}'),
 ('tenant-a','team-a','day-1','bf_fixture_athlete','view-performance','{"reps":7}'),
 ('tenant-a','team-a','day-1','fixture-other-athlete','view-performance','{"reps":99}'),
 ('tenant-a','team-a','day-2','bf_fixture_athlete','view-performance','{"reps":8}'),
 ('tenant-b','team-b','day-1','bf_fixture_athlete','view-performance','{"reps":9}');
INSERT INTO resource_grant VALUES ('team-a','bf_fixture_coach','bf_fixture_athlete','day-1','view-assignment',1,1,true,statement_timestamp()+interval '1 hour');
COMMIT;
