# Kestara — Database Schema Blueprint

> **Status:** Draft blueprint reconciled against implemented local migrations through KP-100 and forum reads through KP-104
> **Target:** Supabase PostgreSQL
> **Scope:** Initial entity inventory and schema conventions for all eight modules
> **Implementation status (2026-12-14):** E01, the KP-35 subset of E02, KP-84/KP-88 learning content, KP-92 learning progress, KP-96 learning-material soft deletion, KP-100 mentorship scheduling, and the forum work through KP-128 have local migrations in `supabase/migrations/`. Remote migrations have **not** been applied. Other requirements may remain proposed; see their feature and migration status before implementation.

## 1. How to Read This Blueprint

This document combines the proposed data model with implementation notes. Sections marked implemented describe local repository migrations, not a claim that those migrations have been applied to the remote Supabase project.

- **Confirmed project requirement** means the need was explicitly described in the Kestara PBI supplied by the owner.
- **Design proposal** means a suggested table, field, relationship, or constraint to support that requirement.
- **TBD** means the product owner/PM or original proposal must decide before implementation.

The original proposal ERD was not available in the current documentation review. Therefore, this blueprint must be reconciled against that ERD before it becomes final.

## 2. General PostgreSQL Conventions

| Concern | Proposed convention |
|---|---|
| Primary identifiers | UUID |
| Timestamps | `TIMESTAMPTZ`, stored in UTC |
| Primary key | `id UUID PRIMARY KEY DEFAULT gen_random_uuid()` except identity-linked profile ID |
| Identity profile ID | `public.users.id` references `auth.users.id` |
| Ownership | Explicit `user_id`, `created_by`, or role-specific FK |
| Text statuses | `TEXT` with CHECK constraints initially; use enum types only after status lifecycle is stable |
| Money | `NUMERIC`, never floating-point, if payment is later required |
| JSON | Use `JSONB` only for genuinely flexible attributes, not to avoid relational modeling |
| Indexes | Add indexes for FK columns and frequent filter/sort paths |
| Updates | Use a consistent `updated_at` trigger or application mechanism |
| Deletion | Prefer status/deactivation where history or references must remain |
| Migrations | Version-controlled SQL in `supabase/migrations/` |

Do not store passwords in application tables. Do not store service keys or other secrets in the database as ordinary profile attributes.

## 3. Identity and Profile Tables

### 3.1 `auth.users` — Supabase managed

Authentication identity and credential storage. Do not create this table manually or use application migrations to redefine Supabase-managed columns.

### 3.2 `public.users` — proposed

| Column | Proposed type | Notes |
|---|---|---|
| `id` | UUID PK/FK | References `auth.users.id` |
| `full_name` | TEXT | Required display name |
| `role` | TEXT | `jobseeker`, `mentor`, `recruiter`, `admin` |
| `account_status` | TEXT | Proposed: `active`, `suspended`, `deactivated` |
| `avatar_path` | TEXT | Storage path, optional |
| `phone_number` | TEXT | Optional; private |
| `bio` | TEXT | Optional |
| `created_at` | TIMESTAMPTZ | Creation time |
| `updated_at` | TIMESTAMPTZ | Last update |

Email should be read from Auth unless a separately approved synchronization requirement exists. Do not accept role or account status from a user-editable profile update.

### 3.3 Role extension tables — proposed / TBD

- `public.jobseekers`
- `public.mentors`
- `public.recruiters`

Use one-to-one extension tables only if role-specific attributes need relational structure. Their exact fields must come from approved requirements. Do not create empty extension tables solely because they appeared in an early sketch.

### 3.4 Shared professional profile data

`public.user_skills` and `public.portfolio_items` are shared across Jobseeker, Mentor, and Recruiter.

#### `public.user_skills`

| Column | Proposed type | Required |
|---|---|---|
| `id` | UUID PK | Yes |
| `user_id` | UUID FK → `public.users.id` | Yes |
| `skill_name` | TEXT | Yes |
| `category` | TEXT | No |
| `proficiency_level` | TEXT | TBD |
| `description` | TEXT | No |
| `created_at` | TIMESTAMPTZ | Yes |
| `updated_at` | TIMESTAMPTZ | Yes |

Proposed business rule: the owner must have role `jobseeker`, `mentor`, or `recruiter`.

#### `public.portfolio_items`

| Column | Proposed type | Required |
|---|---|---|
| `id` | UUID PK | Yes |
| `user_id` | UUID FK → `public.users.id` | Yes |
| `title` | TEXT | Yes |
| `description` | TEXT | No |
| `project_url` | TEXT | No |
| `media_path` | TEXT | No |
| `start_date` | DATE | No |
| `end_date` | DATE | No |
| `created_at` | TIMESTAMPTZ | Yes |
| `updated_at` | TIMESTAMPTZ | Yes |

Validate URL formats and date rules at the application boundary and, where appropriate, with database constraints.

## 4. Company and Vacancy Tables

**Implementation status (E04-C / E02-U):** `public.companies`, `public.company_memberships`, and `public.job_vacancies` are implemented as a local SQL migration in `supabase/migrations/20261113000000_e02_e04_companies_vacancies.sql`, together with RLS policies, helper functions, and column-level grants. The migration has been applied and its policies verified against a disposable local PostgreSQL instance, but it has **not** been applied to the remote Supabase project. Vacancy creation (E02-C), listing (E02-R), and deletion (E02-D) still have no application-layer implementation.

Implementation status (KP-35): `public.jobs`, `public.job_skill_requirements`, `public.companies`, and `public.company_memberships` are implemented locally for KP-35. Remote migrations have not been applied.

### `public.companies` — implemented

| Column | Type | Notes |
|---|---|---|
| `id` | UUID PK | `gen_random_uuid()` |
| `name` | TEXT NOT NULL | `length(btrim(name)) > 0` |
| `description` | TEXT | Optional |
| `website` | TEXT | Optional; validated as absolute http(s) URL in the app layer |
| `location` | TEXT | Optional |
| `logo_path` | TEXT | Storage object path only, never a public URL |
| `created_by` | UUID FK → `public.users.id` | `ON DELETE SET NULL`; always the authenticated actor |
| `created_at`, `updated_at` | TIMESTAMPTZ | `set_updated_at` trigger |

KP-35 minimum fields: `id`, `name`, `created_at`, and `updated_at`.

Duplicate detection uses two unique indexes: a normalized name (`regexp_replace(lower(btrim(name)), '\s+', ' ', 'g')`) and a normalized website domain (`public.company_website_domain(website)`, ignoring scheme, `www.`, path, port, query, and fragment).

### `public.company_memberships` — implemented

| Column | Type | Notes |
|---|---|---|
| `id` | UUID PK | |
| `company_id` | UUID FK → `public.companies.id` | `ON DELETE CASCADE` |
| `user_id` | UUID FK → `public.users.id` | `ON DELETE CASCADE` |
| `role` | TEXT | `owner` or `member` |
| `created_at` | TIMESTAMPTZ | |

KP-35 membership fields and rules: `id`, `company_id`, `user_id`, `membership_status`, `verified_by`, `verified_at`, `revoked_by`, `revoked_at`, `created_at`, and `updated_at`.

Constraints enforce one row per `(company_id, user_id)`, valid `pending`/`verified`/`revoked` states, consistent verifier/revoker timestamps, and no self-verification. Foreign keys use `ON DELETE RESTRICT` so referenced companies, members, and administrators cannot be removed through cascading deletion. Only an active Admin may use the verification/revocation RPCs. Recruiters can read only their own membership rows; verifier identities are not selectable by authenticated clients. Company names are visible to recruiters only while their membership is verified.

#### OPEN-004 — resolved

The Project Owner resolved OPEN-004 on 2026-11-14: a Recruiter may publish a vacancy only for a company where that Recruiter has a `verified` membership. The database, API, and UI enforce this rule; the client never supplies the recruiter identity.

`public.jobs.company_id` is nullable only to preserve existing legacy rows. A database trigger and the create RPC require a company for every new job. Existing rows remain unassigned; no company or membership is inferred for them.

Company membership requests/creation and a full company-management module remain out of scope. Pending membership rows must be provisioned through a trusted administrative process before an Admin verifies them.

Unique `(company_id, user_id)`. The owner row for a recruiter who registers a company is created by the `companies_create_owner_membership` trigger (SECURITY DEFINER), so company and ownership are committed in one statement. Membership invitation and approval lifecycle remain TBD.

Authorization must never assume every Recruiter can edit every company.

### `public.job_vacancies` — implemented

| Column | Type | Notes |
|---|---|---|
| `id` | UUID PK | |
| `company_id` | UUID FK → `public.companies.id` | `ON DELETE CASCADE`; immutable after insert (no UPDATE grant) |
| `recruiter_id` | UUID FK → `public.users.id` | `ON DELETE CASCADE`; immutable after insert |
| `title` | TEXT NOT NULL | `length(btrim(title)) > 0` |
| `description` | TEXT NOT NULL | `length(btrim(description)) > 0` |
| `required_skills` | JSONB NOT NULL | Default `'[]'`; constrained to `jsonb_typeof = 'array'` |
| `employment_type` | TEXT | `full_time`, `part_time`, `contract`, `internship`, `freelance`, or NULL |
| `location` | TEXT | Optional |
| `is_active` | BOOLEAN NOT NULL | Default `true`; `false` means closed/hidden from jobseekers |
| `created_at`, `updated_at` | TIMESTAMPTZ | `set_updated_at` trigger |

### `public.jobs` (KP-35) — implemented

Implemented attributes include `id`, nullable-for-legacy `company_id`, `created_by`, title, description, location, employment type, status, publication timestamp, and created/updated timestamps. The company foreign key uses `ON DELETE RESTRICT`. New job inserts require `company_id`; legacy rows with `NULL` remain untouched until an approved assignment process exists.

### `public.job_skill_requirements`

Proposed, not implemented. Required skills are currently stored as the `job_vacancies.required_skills` JSONB array; a normalized skill table with required level and importance remains TBD (matching weights are not defined and must not be invented).

## 5. Application and Blind Profile Tables

Support PBI-05.

### `public.applications`

Proposed attributes:
- `id`
- `job_id`
- `applicant_id`
- application status
- submitted timestamp
- updated timestamp

A uniqueness rule for `(job_id, applicant_id)` is recommended if duplicate applications are not allowed; confirm cancellation and reapplication policy first.

### `public.application_events`

Proposed history of status changes:
- `id`
- `application_id`
- actor ID
- previous status
- new status
- note, subject to privacy policy
- created timestamp

Blind Profile is not necessarily a separate base table. Prefer a controlled view/RPC/server use case that returns only an approved allowlist of candidate fields to an authorized recruiter. Do not expose identity fields and then hide them in frontend code.

The blind-profile allowlist, matching score, and identity reveal conditions are TBD.

## 6. Micro-Learning Tables

Support PBI-03.

### `public.training_materials` (implemented, KP-84 / KP-88 / KP-96)

Columns: `id`, `title`, `summary`, `content_type` (`article` | `video` | `module`), `content_body`, `media_url`, `category`, `skill_tag`, `estimated_minutes`, `is_published`, `created_by`, `created_at`, `updated_at`, `deleted_at`, and `deleted_by`.

- `content_type = 'video'` requires `media_url`; `article` and `module` require `content_body`.
- `media_url` must be an http or https URL with a public host. Only YouTube and Vimeo HTTPS links are embedded; other hosts open as a normal external link.
- KP-92 content edits require both non-empty `content_body` and a valid public http(s) `media_url`.
- New rows default to `is_published = false`, so a create action always lands in the draft state described by E03-C.
- `content_body` is plain text and is rendered as paragraphs, never as HTML.
- `estimated_minutes` is nullable: null means the duration was not stated, not zero.
- KP-96 archives material by setting `deleted_at` and `deleted_by` and clearing `is_published`; it does not delete the row. Public reads require `is_published = true` and `deleted_at IS NULL`, while Admin management queries show active rows only.
- `learning_progress.training_material_id` remains intact for archived rows. `public.get_my_learning_history()` returns only the caller's progress, material title, state, and activity timestamps, allowing history to show an archive badge without returning archived content or links.

### `public.learning_progress` (implemented, KP-92)

Columns: `id`, `user_id`, `training_material_id`, `status`, `started_at`, `completed_at`, `last_activity_at`, `created_at`, `updated_at`.

- One progress row exists per user and training material. No row means `not_started`; opening a published material records `in_progress`; the learner's explicit completion action records `completed`.
- Status values are `not_started`, `in_progress`, and `completed`. The Admin may read and update progress rows; a user may read and update only their own rows for published materials.
- No percentage or completion score is inferred. `completed` means the learner explicitly marked the material complete.
- Foreign keys restrict account and material deletion while progress history exists, rather than silently deleting it.
- The additive schema, grants, and policies are defined in `20261214120000_kp92_learning_progress.sql`; migrations remain local until separately applied.
- KP-96 adds archive metadata, active-material indexes and the caller-scoped history RPC in `20261214130000_kp96_soft_delete_learning_materials.sql`. The migration is local and has not been applied remotely.

## 7. Skill Assessment Tables

Support PBI-06.

| Proposed table | Purpose |
|---|---|
| `public.assessments` | Test definition/category |
| `public.assessment_questions` | Question bank |
| `public.assessment_options` | Multiple-choice options, if that question type is approved |
| `public.assessment_attempts` | User attempt and result |
| `public.assessment_answers` | Answers submitted during an attempt |
| `public.assessment_certificates` | Optional certificate/result record if required |

Important security rule: correct answers, scoring keys, and privileged question-bank fields must not be exposed to candidate clients. Return only question data required for the active attempt. Score calculation should happen in a trusted server/database path.

Question types, scoring rules, attempt limits, retakes, certificate issuance, and result visibility are TBD.

## 8. Mentorship Tables

### KP-100 implementation status

The local migration `supabase/migrations/20261214100000_kp100_mentorship_scheduling.sql` implements mentorship request creation and participant reads. The migration is not applied remotely. The application uses `public.users` as the profile table linked to `auth.users`; there is no `public.profiles` table.

### `public.mentor_availabilities` — implemented locally

| Column | Type | Notes |
|---|---|---|
| `id` | UUID PK | `gen_random_uuid()` |
| `mentor_id` | UUID FK -> `public.users.id` | `ON DELETE CASCADE`; the row owner must have the Mentor role |
| `day_of_week` | SMALLINT | PostgreSQL convention: 0=Sunday through 6=Saturday |
| `start_time`, `end_time` | TIME | `start_time < end_time` |
| `created_at`, `updated_at` | TIMESTAMPTZ | `updated_at` is maintained by `set_updated_at` |

`(mentor_id, day_of_week, start_time)` is unique and an index supports mentor/day availability lookup. Mentors can read and manage their own rows. Active authenticated users can read availability for the booking flow. If a mentor has no availability rows, the application and booking RPC use the default Monday-Friday schedule, 09:00-17:00. Any custom rows replace the default schedule.

### `public.mentorship_sessions` — implemented locally

| Column | Type | Notes |
|---|---|---|
| `id` | UUID PK | `gen_random_uuid()` |
| `jobseeker_id` | UUID FK -> `public.users.id` | Requesting Jobseeker |
| `mentor_id` | UUID FK -> `public.users.id` | Assigned active Mentor |
| `session_date` | DATE | Requested session date |
| `start_time` | TIME | Whole-hour start; KP-100 sessions are 60 minutes |
| `duration_minutes` | SMALLINT | Default and constraint: `60` |
| `topic` | TEXT | Trimmed length 5-1000 characters |
| `status` | TEXT | Default `pending`; check: `pending`, `approved`, `rejected`, `completed`, `cancelled` |
| `created_at`, `updated_at` | TIMESTAMPTZ | `updated_at` is maintained by `set_updated_at` |

The requester and mentor must differ. Foreign keys reference `public.users.id` (which is the application's profile/role record), not a separate profile table. Indexes support per-participant dashboard queries. A partial unique index on `(mentor_id, session_date, start_time)` for `pending` and `approved` sessions prevents an active slot from being booked twice. A transaction-scoped advisory lock serializes booking attempts for the same mentor and date.

`public.create_mentorship_session(uuid, date, time, text)` is the only client-authorized creation path. It verifies the caller is an active Jobseeker, the selected mentor is active, the date/time is valid and within configured or default availability, and the active slot is not occupied. It creates the request with `pending` status. `public.list_active_mentors()` returns active mentor names and availability for the booking form. `public.get_my_mentorship_sessions()` returns session details and participant display names only to a participating Jobseeker or Mentor.

Session approval/update, cancellation, rescheduling, notes, private messaging, and retention rules are not implemented by KP-100/KP-104 and remain separate requirements.

## 9. Community Forum Tables

Support PBI-08.

| Proposed table | Purpose |
|---|---|
| `public.forum_topics` | Published community discussion topic/thread; existing KP-119 migration |
| `public.forum_posts` | Opening post and replies with `topic_id`, `author_id`, `parent_post_id`, body, status, timestamps, and `edited_at`; existing KP-119/KP-124/KP-128 migrations |

Forum read access is implemented through `getForumTopics`, `getForumThread`, and KP-104 `getRecentForumDiscussions`. The recent preview returns each published topic and its latest published post with a display name from `forum_author_names`; the full thread remains at `/komunitas/[id]`. `GET /api/forum/discussions/recent` is authenticated and bounded to five previews. Existing RLS hides non-published topics/posts.

KP-104 displays recent community discussions beside mentorship schedules. It does not add a `forum_topic_id` foreign key: forum topics are not individually associated with mentorship sessions. Edit windows, moderation, deletion behavior, and retention remain governed by their existing requirements.

## 10. Administrative Audit

### `public.admin_audit_logs` — proposed

Suggested fields:
- `id`
- `actor_user_id`
- action name
- target entity type and ID
- safe metadata
- created timestamp

Do not store passwords, tokens, private file contents, or unnecessary PII in audit metadata. Audit log insertions should be server-controlled. Ordinary users must not update or delete audit records.

## 11. Status Lifecycle — Provisional

Potential values are examples only and must be approved per module:

| Entity | Possible states |
|---|---|
| User account | `active`, `suspended`, `deactivated` |
| Job | `draft`, `published`, `closed` |
| Application | `submitted`, `screening`, `interview`, `accepted`, `rejected`, `cancelled` |
| Learning module | `draft`, `published`, `archived` |
| Mentorship session | Implemented KP-100 values: `pending`, `approved`, `rejected`, `completed`, `cancelled`; new requests start as `pending` |
| Forum content | `published`, `hidden`, `removed` |

Do not reuse one generic status field or lifecycle across unrelated entities.

## 12. Constraints and Indexes to Consider

Final indexes must be based on query patterns, but review these candidates:

- `public.user_skills(user_id)`
- `public.portfolio_items(user_id)`
- `public.company_memberships(user_id, membership_status)`
- `public.company_memberships(company_id, membership_status)`
- `public.jobs(company_id)`
- `public.jobs(company_id, status)`
- `public.applications(job_id, status)`
- `public.applications(applicant_id, created_at)`
- `public.learning_progress(user_id, learning_module_id)` with a uniqueness rule if one progress row per user/module is intended
- `public.assessment_attempts(user_id, assessment_id)`
- `public.mentor_availabilities(mentor_id, day_of_week, start_time)` unique lookup
- `public.mentorship_sessions(mentor_id, session_date, start_time)` partial unique for `pending`/`approved`
- `public.mentorship_sessions(jobseeker_id, created_at DESC)` dashboard lookup
- `public.mentorship_sessions(mentor_id, created_at DESC)` dashboard lookup
- `public.forum_posts(topic_id, created_at)`

The unique constraint on `company_memberships(company_id, user_id)` also provides the lookup index for that pair. Indexes do not replace RLS.

## 13. Hard Deletion and Referential Integrity

Default account action is deactivation, not immediate physical deletion.

Before hard deletion:
- Determine academic, legal, and product retention requirements.
- Identify dependent applications, assessment results, mentorship history, and forum content.
- Decide anonymization versus deletion.
- Preserve required audit history without retaining unnecessary personal data.
- Implement a reviewed server-side purge workflow.
- Test foreign-key behavior.
- Membership revocation currently blocks future job creation and removes that company from the recruiter's verified-company list. It does not automatically delete, close, or reassign existing jobs; the long-term ownership/visibility behavior remains OPEN-008.

Do not add broad `ON DELETE CASCADE` rules that could silently erase important history.

## 14. Approval Checklist

- [ ] Compare entities with the original proposal ERD.
- [ ] Confirm role-specific profile fields.
- [ ] Approve `public.users` and Auth identity relationship.
- [ ] Approve shared `user_skills` and `portfolio_items`.
- [x] Approve the KP-35 authorization rule: only a Recruiter with verified membership may publish for a company (DEC-037). Company onboarding and legacy-job assignment remain open.
- [ ] Approve job and application lifecycles.
- [ ] Approve Blind Profile field allowlist.
- [x] Record the KP-92 learning progress model and status transitions.
- [ ] Approve assessment question/answer security.
- [x] Record KP-100 booking rules: one-hour whole-hour slots, weekday default availability, active-slot conflict prevention, and `pending` initial status.
- [ ] Approve mentorship update/cancellation, rescheduling, messaging, and retention rules.
- [ ] Approve forum moderation and deletion model.
- [ ] Approve audit and account retention policy.
- [ ] Approve naming, constraints, indexes, and migration order.

---

**Status:** Draft. This data dictionary includes local implementation facts through KP-100 and KP-104 forum reads, plus proposed future entities. Reconcile remaining proposals with the original Kestara ERD and obtain approval before implementing additional database behavior.
