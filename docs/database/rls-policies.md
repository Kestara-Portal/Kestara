# Kestara — Row Level Security (RLS) Blueprint

> **Status:** Draft policy matrix; E01, KP-35, KP-92, KP-96, KP-100, and forum read policies are implemented locally, not applied remotely
> **Target:** Supabase PostgreSQL  
> **Purpose:** Define row-level access expectations before writing SQL policies.

## 1. Security Principles

1. Enable RLS on every exposed application table unless a documented exception is approved.
2. Define `SELECT`, `INSERT`, `UPDATE`, and `DELETE` policies separately where needed.
3. Apply least privilege.
4. Verify identity using the authenticated Supabase user, not a user ID supplied by the browser.
5. Verify role and ownership in trusted database/server logic.
6. Restrict database grants as well as row policies.
7. Do not expose service-role/secret keys to browsers.
8. Do not assume an Admin role means unrestricted access to all sensitive user content.
9. Test both allowed and denied paths for every role.
10. Treat Storage object policies separately from table policies.

## 2. Role Definitions

- `jobseeker`
- `mentor`
- `recruiter`
- `admin`

Public registration is permitted only for the first three. Admin provisioning is controlled.

The authoritative role source and helper-function implementation must be finalized before policies are written. Do not trust user-editable metadata.

## 3. Proposed Access Matrix

Legend:
- **Own**: only rows owned by the authenticated user.
- **Scoped**: only records connected to an authorized company, job, session, or topic.
- **Published**: records intentionally published for the relevant audience.
- **Controlled**: server-side or narrowly scoped administrative operation.
- **Deny**: no direct access.
- **TBD**: product requirement must decide.

| Data area | Jobseeker | Mentor | Recruiter | Admin |
|---|---|---|---|---|
| Own `users` profile | Read/update allowed fields | Own | Own | Controlled account-management fields |
| Other users' private profile fields | Deny by default | Deny | Deny | Controlled, minimum necessary |
| `user_skills` | Own CRUD | Own CRUD | Own CRUD | No blanket content access |
| `portfolio_items` | Own CRUD | Own CRUD | Own CRUD | No blanket content access |
| Role extension profile | Own | Own | Own | Controlled |
| Company records | Deny | Deny | Read only with own verified membership | No direct CRUD; verification RPC controlled |
| Company membership | Deny | Deny | Read own status only; no verifier identity or direct writes | Verify/revoke through active-admin RPCs |
| Jobs | Read published | Read published if product allows | Read own jobs; create/publish only through verified-company RPC | Controlled |
| Job skill requirements | Read with published job | Read with published job if allowed | Scoped company CRUD | Controlled |
| Applications | Create/read/cancel own | Deny unless explicitly required | Scoped read and status update | Controlled |
| Blind Profile projection | Deny | Deny | Scoped authorized read | No blanket identity bypass |
| Learning modules | Read published | Read published if included in audience | Read published if included in audience | CRUD |
| Learning progress | Own | Own if learning is enabled for Mentor | Own if enabled for Recruiter | Controlled support access |
| Assessment question bank | Attempt-safe projection only | TBD | TBD | CRUD |
| Assessment answer keys | Deny | Deny | Deny | Controlled |
| Assessment attempts/results | Own | Own if eligible | Own if eligible | Controlled |
| Mentor availability | Read active schedules | Read and manage own rows | Read active schedules | Read active schedules |
| Mentorship sessions | Read own; create only through booking RPC | Read assigned sessions | Deny | Deny |
| Mentorship messages | Not implemented | Not implemented | Deny | Not implemented |
| Forum topics/posts | Read published; create; edit own published post | Same | Same | Read published; moderation workflow not implemented |
| Admin audit logs | Deny | Deny | Deny | Controlled read; server-controlled insert |

This matrix is a starting proposal. Final permissions must match approved PBI acceptance criteria and privacy requirements.

## 4. Table-Specific Policy Requirements

### `public.users`

- A user can read their own profile.
- A user can update only approved profile fields on their own row.
- A user cannot update `role`, `account_status`, or other privileged fields.
- Admin account listing and status changes must use a controlled administrative path.
- Do not expose all private profile fields to every authenticated user.

### `public.user_skills` and `public.portfolio_items`

- SELECT/INSERT/UPDATE/DELETE must enforce `owner_id = auth.uid()` (using the actual column `user_id`).
- INSERT must reject a supplied `user_id` that differs from the authenticated user.
- UPDATE must validate both existing-row ownership and new-row ownership.
- Only Jobseeker, Mentor, and Recruiter may create/manage these records.
- Other users must not directly query private records.
- Any public or recruiter-facing presentation must use a separately approved projection.

### Company and vacancy data

- A Recruiter may publish only when the authenticated user's membership for that company is `verified`.
- A Recruiter cannot create, verify, revoke, or read another user's membership.
- Only an active Admin may verify or revoke memberships through restricted RPCs.
- Company records are readable only by recruiters with their own verified membership.
- Direct writes to company, membership, job, and job-skill tables are not granted to authenticated clients; job creation is atomic through the validated RPC.
- `jobs.company_id` is nullable only for legacy rows; the database trigger and RPC require it on new jobs.
- Published job visibility must be explicit.
- Draft/closed job visibility must be restricted according to approved business rules.
- Verification and revocation actor/timestamps are stored on the membership row. Full transition history is not implemented.

### Applications and Blind Profile

- A Jobseeker may create an application for an eligible job and access their own application.
- A Jobseeker may cancel only their own application and only in allowed lifecycle states.
- A Recruiter may access applications only for jobs belonging to a company they are authorized to manage.
- Recruiter status updates must follow the approved status transition rules.
- Blind profile data must be exposed through a field allowlist in a controlled view/RPC/server operation.
- Do not grant recruiters direct unrestricted SELECT on candidate identity tables as a shortcut.
- Do not reveal identity fields through joins, object names, file URLs, or error messages.

### Micro-learning

- `public.training_materials` is readable by authenticated users only when `is_published = true` and `deleted_at IS NULL`. The Admin SELECT policy can still inspect archived rows.
- Admin has SELECT, INSERT and UPDATE through `public.is_admin()`. Direct hard DELETE is revoked; archive is an Admin-only UPDATE of `deleted_at`, `deleted_by`, and `is_published`, so progress foreign keys and history remain intact.
- `created_by` is set from the session and cannot be changed by an update (column-level GRANT).
- `public.learning_progress` is readable by its owner and Admin. Users may insert or update only their own progress for published materials; Admin may insert, read, and update progress rows for any user.
- `public.get_my_learning_history()` is a SECURITY DEFINER read path returning only the caller's own progress metadata and material title. It does not expose archived content or media URLs; archived records remain clearly marked in the learner's history.
- Progress status is limited to `not_started`, `in_progress`, and `completed`. There is no percentage score. The learning feature records `in_progress` on the first material visit and `completed` only after the learner explicitly marks it complete.
- Column grants prevent users from changing `user_id` or `training_material_id` after insertion. RLS policies enforce ownership and the published-material requirement; Admin policies use `public.is_admin()`.
- KP-92 policies and grants are in `20261214120000_kp92_learning_progress.sql`. The migration is local and has not been applied remotely.
- KP-96 archive policies, grants and the scoped history function are in `20261214130000_kp96_soft_delete_learning_materials.sql`. The migration is local and has not been applied remotely.

### Skill assessment

- Admin manages assessment definitions and question bank.
- Candidates receive only the question and option data needed for an active attempt.
- Correct answers and scoring keys must not be available through client queries.
- Candidates access only their own attempts, answers, and results.
- Score calculation must occur in a trusted path.

### Mentorship

Implemented locally by `supabase/migrations/20261214100000_kp100_mentorship_scheduling.sql`; this migration has not been applied to the remote project.

#### `public.mentor_availabilities`

- RLS is enabled. Active authenticated users may SELECT availability rows for the booking flow.
- Only an active Mentor may INSERT, UPDATE, or DELETE rows where `mentor_id = auth.uid()`.
- INSERT may set `mentor_id`; UPDATE grants only `day_of_week`, `start_time`, and `end_time`, so ownership cannot be changed.
- `anon` has no grants. Active schedules contain availability data only, not private profile fields.
- When a mentor has no configured rows, the booking RPC and mentor-list RPC use Monday-Friday, 09:00-17:00. Configured rows replace that default.

#### `public.mentorship_sessions`

- RLS is enabled. SELECT is limited to active users where `jobseeker_id = auth.uid()` or `mentor_id = auth.uid()`.
- Authenticated clients have SELECT on approved columns only. There is no direct INSERT, UPDATE, or DELETE grant or policy.
- An active Jobseeker creates a request only through `public.create_mentorship_session(...)`. The SECURITY DEFINER function derives the requester from `auth.uid()`, validates the active Mentor and availability, serializes booking attempts for the mentor/date, prevents an occupied `pending`/`approved` slot, and inserts with `pending`.
- `public.list_active_mentors()` exposes only active mentor IDs, display names, and weekly availability to active authenticated callers.
- `public.get_my_mentorship_sessions()` exposes only sessions in which the caller participates and the two participant display names.
- All three functions use a fixed empty `search_path`, revoke execution from `PUBLIC` and `anon`, and grant execution only to `authenticated`.
- Recruiters and non-participating Admins cannot read session rows through RLS or the participant RPC. Mentor approval/update and cancellation flows are not part of KP-100 and are not enabled by these grants.

The database enforces one-hour whole-hour slots with a partial unique index on `(mentor_id, session_date, start_time)` for `pending`/`approved` sessions. New requests are `pending`; a direct user-supplied status is not accepted.

### Forum

- Forum topic/post reads use the caller's authenticated session. RLS only exposes published content whose parent topic is published.
- `GET /api/forum/discussions/recent` returns bounded previews from the same RLS-protected rows; `forum_author_names` exposes only display names for published forum authors.
- KP-104 adds no table, grant, policy, or session-to-topic relation. The preview is shared community content shown next to mentorship schedules.
- Authenticated users may read content according to forum visibility.
- Authors may edit the body of their own published posts (opening post or reply); the database stamps `edited_at` through a trigger.
- Title, category, status and ownership stay closed to authors, so moderation remains with admin. There is no delete path yet.
- Admin moderation must be controlled.
- A deleted post's replies and audit trail require an explicit retention rule.

### Audit logs

- Ordinary users cannot read, update, or delete administrative audit logs.
- Insertions must be server-controlled.
- Only authorized administrative/audit roles may read the minimum required fields.

## 5. Helper Functions and Recursion

Policy implementation may need helper functions such as:
- current application role
- is active account
- is active member of company
- can access application/job
- is participant in mentorship session

If a helper function reads a table protected by RLS, avoid accidental recursive policy evaluation. A carefully reviewed `SECURITY DEFINER` function may be appropriate, but it must:
- Use a fixed safe `search_path`.
- Fully qualify referenced objects.
- Avoid dynamic SQL unless necessary.
- Perform explicit authorization checks.
- Expose only the minimum result.
- Be granted only to required database roles.
- Be tested for privilege escalation.

Do not create a broad `is_admin()` bypass that grants unrestricted access to all sensitive records.

## 6. RLS Test Matrix

Test with separate authenticated identities for all four roles, plus an unauthenticated client.

| Test | Expected result |
|---|---|
| Unauthenticated user reads protected profile | Denied |
| Jobseeker reads own profile | Allowed |
| Jobseeker updates own bio | Allowed |
| Jobseeker changes own role to Admin | Denied |
| Jobseeker changes own account status | Denied |
| Jobseeker reads another user's private skill | Denied |
| Mentor updates own skill | Allowed |
| Mentor updates Jobseeker's skill | Denied |
| Recruiter deletes another Recruiter's portfolio | Denied |
| Recruiter edits company without membership | Denied |
| Recruiter reads application for unrelated company | Denied |
| Recruiter reads approved blind profile for authorized job | Allowed, redacted fields only |
| Candidate reads assessment correct answer | Denied |
| Candidate reads own assessment result | Allowed |
| User reads another user's private Storage file | Denied |
| Deactivated user performs protected mutation | Denied |
| Jobseeker reads a non-participant mentorship session | Denied |
| Mentor reads a session assigned to them | Allowed |
| Jobseeker directly inserts or changes a session row | Denied; create RPC only |
| Mentor changes another Mentor's availability | Denied |
| Jobseeker books outside configured/default availability | Denied by booking RPC |
| Two requests target the same active mentor slot | One succeeds; the other is rejected |
| Recruiter reads mentorship session data | Denied |
| Ordinary user reads admin audit log | Denied |

## 7. Implementation Gate

For future tables and workflows, do not write production RLS SQL until:
- Final table names and ownership columns are approved.
- Role source and helper functions are approved.
- Company membership rules are approved.
- Blind profile field allowlist is approved.
- Status transition rules are approved.
- Storage policies are designed.
- Automated allow/deny tests are prepared.

KP-100 mentorship and the existing forum policies are implemented locally as exceptions to the draft gate above. They have not been applied remotely; remote migration still requires the project's normal approval and release process.

---

**Status:** Draft access-control blueprint. KP-100 and forum RLS are present in local migrations only; this document does not claim that they have been applied to or verified on the live Supabase project.
