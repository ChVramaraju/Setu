-- Setu Least-Privilege Verification Test for proposed migration 000008
-- (`20261227000008_revoke_excess_authenticated_privileges.sql`).
-- Pure SQL/PL/pgSQL — runs inside a rolled-back transaction so ZERO synthetic rows persist.
-- Expected final output: a single row with result = 'EXCESS_PRIVILEGES_TESTS_PASSED'.

BEGIN;

DO $$
DECLARE
  v_total integer;
  v_ref_cnt integer;
  v_trg_cnt integer;
  v_trn_cnt integer;
  v_col_ref_cnt integer;
  v_sel_cnt integer;
  v_ins_cnt integer;
  v_upd_tbl_cnt integer;
  v_del_tbl_cnt integer;
  v_upd_cols text[];
  v_anon_any integer;
  v_denied boolean;
  v_bad_default integer;
BEGIN
  SELECT count(*) INTO v_total
  FROM information_schema.tables
  WHERE table_schema = 'public' AND table_type = 'BASE TABLE';
  IF v_total <> 36 THEN
    RAISE EXCEPTION 'FAIL: Expected 36 public base tables, found %', v_total;
  END IF;

  -- 1. Zero tables may grant REFERENCES, TRIGGER, or TRUNCATE to `authenticated`
  SELECT
    count(*) FILTER (WHERE has_table_privilege('authenticated', format('%I.%I', table_schema, table_name), 'REFERENCES')),
    count(*) FILTER (WHERE has_table_privilege('authenticated', format('%I.%I', table_schema, table_name), 'TRIGGER')),
    count(*) FILTER (WHERE has_table_privilege('authenticated', format('%I.%I', table_schema, table_name), 'TRUNCATE'))
  INTO v_ref_cnt, v_trg_cnt, v_trn_cnt
  FROM information_schema.tables
  WHERE table_schema = 'public' AND table_type = 'BASE TABLE';

  IF v_ref_cnt <> 0 OR v_trg_cnt <> 0 OR v_trn_cnt <> 0 THEN
    RAISE EXCEPTION 'FAIL: authenticated still holds excess privileges (REF=%, TRG=%, TRN=%)',
      v_ref_cnt, v_trg_cnt, v_trn_cnt;
  END IF;

  -- 2. Zero column-level REFERENCES grants on story_processing_jobs for `authenticated`
  SELECT count(*) INTO v_col_ref_cnt
  FROM information_schema.column_privileges
  WHERE table_schema = 'public'
    AND table_name = 'story_processing_jobs'
    AND grantee = 'authenticated'
    AND privilege_type = 'REFERENCES';
  IF v_col_ref_cnt <> 0 THEN
    RAISE EXCEPTION 'FAIL: authenticated still holds % column-level REFERENCES on story_processing_jobs',
      v_col_ref_cnt;
  END IF;

  -- 3. Verify normal DML grants from migrations 000003, 000004, and 000007 are preserved
  SELECT
    count(*) FILTER (WHERE has_table_privilege('authenticated', format('%I.%I', table_schema, table_name), 'SELECT')),
    count(*) FILTER (WHERE has_table_privilege('authenticated', format('%I.%I', table_schema, table_name), 'INSERT')),
    count(*) FILTER (WHERE has_table_privilege('authenticated', format('%I.%I', table_schema, table_name), 'UPDATE')),
    count(*) FILTER (WHERE has_table_privilege('authenticated', format('%I.%I', table_schema, table_name), 'DELETE'))
  INTO v_sel_cnt, v_ins_cnt, v_upd_tbl_cnt, v_del_tbl_cnt
  FROM information_schema.tables
  WHERE table_schema = 'public' AND table_type = 'BASE TABLE';

  IF v_sel_cnt <> 36 OR v_ins_cnt <> 32 OR v_upd_tbl_cnt <> 26 OR v_del_tbl_cnt <> 21 THEN
    RAISE EXCEPTION 'FAIL: DML grant counts changed (SEL=%, INS=%, UPD=%, DEL=%)',
      v_sel_cnt, v_ins_cnt, v_upd_tbl_cnt, v_del_tbl_cnt;
  END IF;

  -- Exact column-level UPDATE columns from migration 000007 must be intact
  SELECT array_agg(column_name ORDER BY column_name) INTO v_upd_cols
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'story_processing_jobs'
    AND has_column_privilege('authenticated', 'public.story_processing_jobs', column_name, 'UPDATE');
  IF v_upd_cols IS DISTINCT FROM ARRAY['error_code', 'provider', 'status']::text[] THEN
    RAISE EXCEPTION 'FAIL: story_processing_jobs UPDATE columns altered: %', v_upd_cols;
  END IF;

  -- `anon` must remain at zero privileges across all 36 tables
  SELECT count(*) INTO v_anon_any
  FROM information_schema.role_table_grants
  WHERE table_schema = 'public' AND grantee = 'anon';
  IF v_anon_any <> 0 THEN
    RAISE EXCEPTION 'FAIL: anon unexpectedly holds % table grants in public', v_anon_any;
  END IF;

  -- 4. Verify future table created by current migration role does not inherit REF/TRG/TRN for `authenticated`
  CREATE TABLE public._tmp_mig008_default_acl_probe (id uuid PRIMARY KEY);
  IF has_table_privilege('authenticated', 'public._tmp_mig008_default_acl_probe', 'REFERENCES')
     OR has_table_privilege('authenticated', 'public._tmp_mig008_default_acl_probe', 'TRIGGER')
     OR has_table_privilege('authenticated', 'public._tmp_mig008_default_acl_probe', 'TRUNCATE') THEN
    RAISE EXCEPTION 'FAIL: default ACL still grants REFERENCES/TRIGGER/TRUNCATE to authenticated on new tables';
  END IF;
  DROP TABLE public._tmp_mig008_default_acl_probe;

  -- 5. Double-check default ACL metadata directly for current_user in schema public
  SELECT count(*) INTO v_bad_default
  FROM pg_default_acl d
  JOIN pg_roles r ON r.oid = d.defaclrole
  JOIN pg_namespace n ON n.oid = d.defaclnamespace
  WHERE n.nspname = 'public'
    AND r.rolname = current_user
    AND d.defaclobjtype = 'r'
    AND (
      d.defaclacl::text ~ 'authenticated=[^,}]*[Dxt]'
    );
  IF v_bad_default <> 0 THEN
    RAISE EXCEPTION 'FAIL: pg_default_acl for % still grants D/x/t to authenticated', current_user;
  END IF;

  -- 6. Runtime negative checks as `authenticated`: TRUNCATE, CREATE TRIGGER, FK REFERENCES all denied
  -- Create a scratch schema where `authenticated` has CREATE so the FK probe specifically tests
  -- table REFERENCES privilege on `public.stories` (not schema CREATE denial or TEMP restriction).
  CREATE SCHEMA _mig008_fk_probe;
  GRANT USAGE, CREATE ON SCHEMA _mig008_fk_probe TO authenticated;
  EXECUTE 'SET LOCAL ROLE authenticated';

  v_denied := false;
  BEGIN
    TRUNCATE TABLE public.story_processing_jobs;
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN
    RAISE EXCEPTION 'FAIL: authenticated was able to TRUNCATE story_processing_jobs!';
  END IF;

  v_denied := false;
  BEGIN
    TRUNCATE TABLE public.stories;
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN
    RAISE EXCEPTION 'FAIL: authenticated was able to TRUNCATE stories!';
  END IF;

  v_denied := false;
  BEGIN
    CREATE TRIGGER _evil_trg BEFORE INSERT ON public.stories
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN
    RAISE EXCEPTION 'FAIL: authenticated was able to CREATE TRIGGER on stories!';
  END IF;

  v_denied := false;
  BEGIN
    CREATE TABLE _mig008_fk_probe.ref_test (
      s_id uuid REFERENCES public.stories(id)
    );
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN
    RAISE EXCEPTION 'FAIL: authenticated was able to create FK REFERENCES to stories!';
  END IF;

  EXECUTE 'RESET ROLE';
  DROP SCHEMA _mig008_fk_probe CASCADE;
END $$;

SELECT 'EXCESS_PRIVILEGES_TESTS_PASSED' AS result;

ROLLBACK;
