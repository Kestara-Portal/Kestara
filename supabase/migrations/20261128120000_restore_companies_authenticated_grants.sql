-- =============================================================================
-- Kestara — Restore `companies` privileges for authenticated users
-- Migration: 20261128120000_restore_companies_authenticated_grants
--
-- 20261114110000 (KP-35) ran
--   revoke all on public.companies from public, anon, authenticated;
-- and then re-granted only `select (id, name)` to `authenticated`.
-- 20261128110000 (wave 2) restored the anon column list for guest job pages but
-- never restored the authenticated contract, so every server-side read of the
-- company profile fails with 42501 "permission denied for table companies":
--
--   GET  /api/companies            -> 500 (getCompaniesForAdmin: select *)
--   GET  /dashboard/company/[id]/edit -> 500 (findCompany: select *)
--   POST /api/companies            -> 403 (insertCompany: no INSERT privilege)
--   PATCH /api/companies/[id]      -> 403 (saveCompany: no UPDATE privilege)
--   admin soft delete              -> 403 (update status)
--
-- RLS still decides which rows an actor may touch:
--   companies_select_authenticated (using true)
--   companies_insert_staff
--   companies_update_owner
--   companies_admin_all
-- The column allow-lists below keep identifiers and timestamps out of reach,
-- and companies_guard_protected_columns still blocks non-admin changes to
-- status / created_by.
-- =============================================================================

-- Every column is readable: the company profile is public data on the job
-- detail page, and `select *` is used by the admin list and the edit form.
grant select (
  id,
  name,
  description,
  industry,
  location,
  website,
  size,
  logo_path,
  status,
  created_by,
  created_at,
  updated_at
) on public.companies to authenticated;

-- Registration writes only these columns; `id`, `status` and the timestamps are
-- left to their defaults.
grant insert (
  name,
  description,
  website,
  location,
  logo_path,
  created_by
) on public.companies to authenticated;

-- `status` is granted only because the administrator soft-delete path runs as
-- the authenticated admin; the guard trigger rejects it for everyone else.
grant update (
  name,
  description,
  website,
  location,
  logo_path,
  status
) on public.companies to authenticated;
