-- =============================================================================
-- Kestara — Wave 2: database contract, column grants and screening RLS
-- Migration: 20261128110000_wave2_db_contract_and_rls
--
-- Fixes the code/DB contract breaks found in the security audit:
--
--   1. `jobs` SELECT was reduced to a column allow-list (20261114102000) that
--      omits created_by / type / salary / requirements, so `closeJobVacancy`,
--      the job detail page and blind screening all failed with 42501. Grants
--      are extended; anon read is restored for published rows (the policy
--      already existed and the page is built to render for guests).
--   2. Recruiters had no way to read the skills of their own applicants, so
--      every match score computed from an empty list. A scoped policy is added.
--   3. `application_events` and `notifications` had RLS enabled with no INSERT
--      policy, so the audit trail and the KP-62 notification were silently
--      dropped while the API reported success.
--   4. `applications` never got the status CHECK or the (job_id, applicant_id)
--      unique constraint: 20261121100000 created the table first, making the
--      `create table if not exists` in 20261122110000 a no-op.
--   5. `companies` carried two different unique indexes for the same rule
--      (lower(btrim(name)) vs regexp-collapsed whitespace). The app normalizes
--      with the regexp form, so the other one is dropped.
--
-- NOTE ON THE UNIQUE CONSTRAINT: 20261121100000 documents a PM decision that a
-- candidate MAY apply to the same vacancy more than once. This migration
-- applies the unique constraint as requested; duplicates are removed first
-- (newest row kept) and their application_events rows cascade away with them.
-- If the PM decision still stands, drop `applications_job_applicant_unique`
-- and delete the `23505` branch in app/api/applications/route.ts.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. jobs / companies column grants
-- -----------------------------------------------------------------------------
-- Columns read by lib/services/jobs.ts, app/jobs/[id]/page.tsx and
-- lib/services/blind-profile.ts that the KP-35 allow-list left out.
grant select (created_by, company_id, type, salary, requirements)
  on public.jobs to authenticated;

-- Guest visitors may read a published vacancy (jobs_select_published already
-- covers `anon`). created_by stays authenticated-only: it is an account id and
-- nothing on the public page needs it.
grant select (
  id,
  company_id,
  title,
  description,
  location,
  employment_type,
  status,
  published_at,
  created_at,
  updated_at,
  type,
  salary,
  requirements
) on public.jobs to anon;

-- The job detail page embeds the company profile. 20261113000000 revoked all
-- anon access to companies, which turned every guest view into a 404.
grant select (
  id,
  name,
  description,
  industry,
  location,
  website,
  size,
  logo_path,
  status
) on public.companies to anon;

-- -----------------------------------------------------------------------------
-- 2. Screening access for recruiters (skills + limited applicant profile)
--
-- `can_screen_applicant` is SECURITY DEFINER so the policy does not re-enter
-- RLS on applications/jobs/company_memberships. It grants access only to
-- applicants of the caller's own company. Identity masking stays in the
-- service layer (lib/services/applications.ts); the DB cannot mask columns
-- per row, so a recruiter can still read the profile of an applicant they are
-- already authorised to process. That is documented as a residual risk.
-- -----------------------------------------------------------------------------
create or replace function public.can_screen_applicant(target_user_id uuid)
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
      from public.applications a
      join public.jobs j on j.id = a.job_id
      join public.company_memberships m on m.company_id = j.company_id
      where a.applicant_id = target_user_id
        and j.company_id is not null
        and public.current_app_role() = 'recruiter'
        and public.is_active_account()
        and m.user_id = auth.uid()
        and m.membership_status in ('pending', 'verified')
        and m.status <> 'revoked'
    );
$$;

comment on function public.can_screen_applicant(uuid) is
  'True when the caller may screen this user: an admin, or a recruiter of a company the user applied to.';

revoke all on function public.can_screen_applicant(uuid) from public, anon;
grant execute on function public.can_screen_applicant(uuid) to authenticated;

drop policy if exists user_skills_select_recruiter_applicant on public.user_skills;
create policy user_skills_select_recruiter_applicant on public.user_skills
  for select to authenticated
  using (public.can_screen_applicant(user_id));

drop policy if exists users_select_recruiter_applicant on public.users;
create policy users_select_recruiter_applicant on public.users
  for select to authenticated
  using (public.can_screen_applicant(id));

-- -----------------------------------------------------------------------------
-- 3. INSERT policies for the audit trail and the candidate notification
-- -----------------------------------------------------------------------------
create or replace function public.is_application_applicant(
  target_application_id uuid,
  target_user_id uuid
)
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
      and a.applicant_id = target_user_id
  );
$$;

comment on function public.is_application_applicant(uuid, uuid) is
  'True when the application belongs to that applicant. Used to scope notification inserts.';

revoke all on function public.is_application_applicant(uuid, uuid) from public, anon;
grant execute on function public.is_application_applicant(uuid, uuid) to authenticated;

drop policy if exists application_events_insert_recruiter on public.application_events;
create policy application_events_insert_recruiter on public.application_events
  for insert to authenticated
  with check (
    actor_id = auth.uid()
    and public.recruiter_can_manage_application(application_id)
  );

drop policy if exists notifications_insert_recruiter on public.notifications;
create policy notifications_insert_recruiter on public.notifications
  for insert to authenticated
  with check (
    public.recruiter_can_manage_application(reference_id)
    and public.is_application_applicant(reference_id, user_id)
  );

-- -----------------------------------------------------------------------------
-- 4. applications: status domain + one application per candidate per vacancy
-- -----------------------------------------------------------------------------
-- Remove duplicates first (keep the newest row per pair). The deleted rows
-- take their application_events with them (on delete cascade).
delete from public.applications a
using public.applications b
where a.job_id = b.job_id
  and a.applicant_id = b.applicant_id
  and (a.created_at, a.id) < (b.created_at, b.id);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'applications_status_valid'
  ) then
    -- NOT VALID: historical rows are not scanned, so a legacy value cannot
    -- abort the deploy. Every new INSERT/UPDATE is checked immediately; run
    -- `alter table public.applications validate constraint
    --  applications_status_valid;` once existing rows have been reviewed.
    alter table public.applications
      add constraint applications_status_valid
      check (
        status in (
          'submitted',
          'under_review',
          'shortlisted',
          'screening',
          'interview',
          'assessment',
          'accepted',
          'rejected',
          'withdrawn',
          'cancelled'
        )
      ) not valid;
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'applications_job_applicant_unique'
  ) then
    alter table public.applications
      add constraint applications_job_applicant_unique unique (job_id, applicant_id);
  end if;
end;
$$;

-- Recruiters only ever change the status (KP-61). 20261122110000 granted a
-- table-wide UPDATE, which let a scoped recruiter rewrite applicant_id/job_id.
revoke update on public.applications from authenticated;
grant update (status, withdrawal_reason) on public.applications to authenticated;

-- -----------------------------------------------------------------------------
-- 5. companies: one name-normalization rule
-- -----------------------------------------------------------------------------
-- Keep the regexp form used by lib/validations/company.ts (trim + collapse
-- whitespace + lower) and by company_duplicate_exists(). The plain
-- lower(btrim(name)) index from 20261112090000 compares a different value.
create unique index if not exists companies_name_normalized_key
  on public.companies (regexp_replace(lower(btrim(name)), '\s+', ' ', 'g'));

drop index if exists public.companies_normalized_name_key;
