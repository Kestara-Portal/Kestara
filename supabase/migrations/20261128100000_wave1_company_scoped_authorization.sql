-- =============================================================================
-- Kestara — Wave 1: company-scoped authorization for recruiters
-- Migration: 20261128100000_wave1_company_scoped_authorization
--
-- Fixes three authorization gaps found in the security audit:
--
--   1. company_memberships carried three competing state columns
--      (`status` from 20261112090000, `role` from 20261113000000,
--      `membership_status` from 20261114110000) and `is_company_member()`
--      stopped filtering on state in 20261113000000, so a `revoked` membership
--      still granted write access. `membership_status` is now the single source
--      of truth for authorization and every helper blocks `revoked`.
--
--   2. `applications_select_scoped` / `applications_update_recruiter` let any
--      recruiter read and mutate every company's applications. Both are now
--      scoped to jobs whose `company_id` belongs to a company the caller is a
--      valid member of. Admin keeps full access.
--
--   3. Recruiters could confirm the existence of another company's records.
--      The scope helpers return false instead, so RLS answers as if the row did
--      not exist.
--
-- Decision recorded here (needs Project Owner confirmation): a membership in
-- `pending` state is treated as valid for *profile* management, because the
-- company-owner trigger (20261113000000) creates the owner row as `pending`
-- and verification is an admin step (`admin_verify_company_membership`). Only
-- `verified` memberships may publish jobs (enforced by
-- `create_job_with_skills`). `revoked` is always denied.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Single source of truth for "may this caller act for this company?"
-- -----------------------------------------------------------------------------
create or replace function public.is_valid_company_membership(target_company_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.company_memberships m
    where m.company_id = target_company_id
      and m.user_id = auth.uid()
      and m.membership_status in ('pending', 'verified')
      and m.status <> 'revoked'
  );
$$;

comment on function public.is_valid_company_membership(uuid) is
  'True when the caller holds a non-revoked membership (pending or verified) for the company.';

revoke all on function public.is_valid_company_membership(uuid) from public, anon;
grant execute on function public.is_valid_company_membership(uuid) to authenticated;

-- Redefine the helpers the existing policies already depend on, so every policy
-- that used to ignore membership state now honours it.
create or replace function public.is_company_member(target_company_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.is_valid_company_membership(target_company_id), false);
$$;

create or replace function public.is_company_owner(target_company_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.company_memberships m
    where m.company_id = target_company_id
      and m.user_id = auth.uid()
      -- `role` is the column written by the owner trigger; `membership_role`
      -- is the column the table was first created with. Accept either so the
      -- two legacy columns cannot disagree in a way that grants extra access.
      and (m.role = 'owner' or m.membership_role = 'owner')
      and m.membership_status in ('pending', 'verified')
      and m.status <> 'revoked'
  );
$$;

comment on function public.is_company_member(uuid) is
  'True when the caller holds a non-revoked membership for the company.';
comment on function public.is_company_owner(uuid) is
  'True when the caller holds a non-revoked owner membership for the company.';

revoke all on function public.is_company_member(uuid) from public, anon;
revoke all on function public.is_company_owner(uuid) from public, anon;
grant execute on function public.is_company_member(uuid) to authenticated;
grant execute on function public.is_company_owner(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Job / application scope helpers
--
-- SECURITY DEFINER so a policy can evaluate them without re-entering RLS on
-- jobs, company_memberships and applications (which would recurse).
-- -----------------------------------------------------------------------------
create or replace function public.recruiter_can_manage_job(target_job_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce(public.is_admin(), false)
    or exists (
      select 1
      from public.jobs j
      join public.company_memberships m on m.company_id = j.company_id
      where j.id = target_job_id
        and j.company_id is not null
        and public.current_app_role() = 'recruiter'
        and public.is_active_account()
        and m.user_id = auth.uid()
        and m.membership_status in ('pending', 'verified')
        and m.status <> 'revoked'
    );
$$;

comment on function public.recruiter_can_manage_job(uuid) is
  'True for an admin, or for an active recruiter with a valid membership in the job''s company. Jobs without a company are admin-only.';

create or replace function public.recruiter_can_manage_application(target_application_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.applications a
    where a.id = target_application_id
      and public.recruiter_can_manage_job(a.job_id)
  );
$$;

comment on function public.recruiter_can_manage_application(uuid) is
  'True when the caller may act on this application (admin, or recruiter of the vacancy''s company).';

revoke all on function public.recruiter_can_manage_job(uuid) from public, anon;
revoke all on function public.recruiter_can_manage_application(uuid) from public, anon;
grant execute on function public.recruiter_can_manage_job(uuid) to authenticated;
grant execute on function public.recruiter_can_manage_application(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- public.applications — company-scoped recruiter read/update
-- -----------------------------------------------------------------------------
drop policy if exists applications_select_scoped on public.applications;
create policy applications_select_scoped on public.applications
  for select to authenticated
  using (
    applicant_id = auth.uid()
    or public.recruiter_can_manage_job(job_id)
  );

drop policy if exists applications_update_recruiter on public.applications;
create policy applications_update_recruiter on public.applications
  for update to authenticated
  using (public.recruiter_can_manage_job(job_id))
  with check (public.recruiter_can_manage_job(job_id));
