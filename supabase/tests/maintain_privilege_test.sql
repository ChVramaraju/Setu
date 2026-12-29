-- Setu Least-Privilege Verification Test for proposed migration 000009 (PG 17+ MAINTAIN).
-- Runs inside a rolled-back transaction. Expected result: 'MAINTAIN_PRIVILEGE_TESTS_PASSED'.

BEGIN;

DO $$
DECLARE
  v_maintain_cnt integer;
  v_svc_maintain_cnt integer;
  v_denied boolean;
BEGIN
  IF current_setting('server_version_num')::int < 170000 THEN
    RAISE NOTICE 'PostgreSQL < 17: MAINTAIN privilege does not exist; skipping assertions.';
    RETURN;
  END IF;

  SELECT
    count(*) FILTER (WHERE has_table_privilege('authenticated', format('%I.%I', table_schema, table_name), 'MAINTAIN')),
    count(*) FILTER (WHERE has_table_privilege('service_role', format('%I.%I', table_schema, table_name), 'MAINTAIN'))
  INTO v_maintain_cnt, v_svc_maintain_cnt
  FROM information_schema.tables
  WHERE table_schema = 'public' AND table_type = 'BASE TABLE';

  IF v_maintain_cnt <> 0 THEN
    RAISE EXCEPTION 'FAIL: authenticated still holds MAINTAIN on % public tables', v_maintain_cnt;
  END IF;
  IF v_svc_maintain_cnt <> 36 THEN
    RAISE EXCEPTION 'FAIL: service_role MAINTAIN count changed unexpectedly (%)', v_svc_maintain_cnt;
  END IF;

  CREATE TABLE public._tmp_mig009_probe (id uuid PRIMARY KEY);
  IF has_table_privilege('authenticated', 'public._tmp_mig009_probe', 'MAINTAIN') THEN
    RAISE EXCEPTION 'FAIL: default ACL still grants MAINTAIN to authenticated on new tables';
  END IF;
  DROP TABLE public._tmp_mig009_probe;

  EXECUTE 'SET LOCAL ROLE authenticated';

  v_denied := false;
  BEGIN
    LOCK TABLE public.activity_events IN ACCESS EXCLUSIVE MODE;
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN
    RAISE EXCEPTION 'FAIL: authenticated was able to acquire ACCESS EXCLUSIVE lock on activity_events!';
  END IF;

  EXECUTE 'RESET ROLE';
END $$;

SELECT 'MAINTAIN_PRIVILEGE_TESTS_PASSED' AS result;

ROLLBACK;
