-- =============================================================================
-- Kestara — Profile career fields
-- Migration: 20261128130000_profile_career_fields
--
-- Adds the three career columns the profile settings page edits directly:
--   education_level      free text, e.g. "S1 Teknik Informatika"
--   years_of_experience  whole years, 0-80, null when not provided
--   experience_summary   short free text
--
-- No fixed domain is invented for education_level: the Project Owner has not
-- approved an enum, so the column stays free text and the UI offers no options.
--
-- Grants: 20261110090100 revoked table-wide UPDATE on public.users and granted
-- only (full_name, bio, phone_number, avatar_path). Grants are cumulative per
-- column, so the three new columns are added here. `role` and `account_status`
-- stay outside the allow-list. SELECT on public.users is already table-wide for
-- `authenticated`, so the new columns are readable exactly where RLS allows a
-- row: own profile, admin, and a recruiter screening their own applicant
-- (users_select_recruiter_applicant).
--
-- NOTE on applications RLS: `applications_select_scoped` and
-- `applications_update_recruiter` were already scoped to the recruiter's own
-- company by 20261128100000 (via recruiter_can_manage_job(job_id)), which is
-- applied. Nothing is redefined here; re-asserting an identical policy would
-- only create a second source of truth to drift from.
-- =============================================================================

alter table public.users
  add column if not exists education_level text,
  add column if not exists years_of_experience integer,
  add column if not exists experience_summary text;

comment on column public.users.education_level is
  'Free-text education level entered by the account owner. No enum approved yet.';
comment on column public.users.years_of_experience is
  'Whole years of professional experience, 0-80, or null when not provided.';
comment on column public.users.experience_summary is
  'Short free-text summary of professional experience.';

-- Data sanity only: a negative year count is meaningless, and the upper bound
-- catches obvious typos. It is not an eligibility rule.
alter table public.users
  drop constraint if exists users_years_of_experience_range;
alter table public.users
  add constraint users_years_of_experience_range
  check (years_of_experience is null or (years_of_experience >= 0 and years_of_experience <= 80));

grant update (education_level, years_of_experience, experience_summary)
  on public.users to authenticated;
