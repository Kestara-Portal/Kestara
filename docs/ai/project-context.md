# Kestara — AI Project Context

> **Status:** Draft quick context. Read the linked detailed docs before implementation.

## Product

Kestara is a career development and recruitment platform with competency-oriented recruitment, learning, mentorship, community, and a Blind Profile concept.

## Roles

- `jobseeker`
- `mentor`
- `recruiter`
- `admin`

Public registration: Jobseeker, Mentor, Recruiter. Admin provisioning is controlled.

Skills Matrix and Portfolio apply to Jobseeker, Mentor, and Recruiter.

## Modules

1. Account and User Profile.
2. Job Vacancy.
3. Micro-Learning.
4. Company Partner Data.
5. Job Application and Blind Profile.
6. Skill Assessment.
7. Mentorship Schedule and Sessions.
8. Community Discussion Forum.

## Jira Rule

One module = one Epic. Each CRUD operation (Create, Read, Update, Delete) is a separate PBI/User Story. Eight modules therefore map to 32 CRUD PBI references. Actual Jira keys must be retrieved from the existing board.

## Architecture and Technology

- Architecture style: Three-Tier Architecture.
- Current branch stack: Next.js 16 App Router, React, TypeScript, Tailwind CSS, Supabase PostgreSQL/Auth/Storage/RLS. Legacy Prisma/NextAuth packages and code still coexist; do not assume the migration is complete.
- Target backend: Supabase PostgreSQL, Auth, Storage, RLS.
- Supabase status: project created and confirmed by Project Owner (ref `yzactdxbzzuskdfituzx`). Local migrations include KP-100 mentorship scheduling; remote migrations have **not** been applied.
- Migration strategy: full migration. Do not remove legacy stack until replacement and regression tests pass.
- Current implementation facts: E01 foundation, KP-35 company/job authorization, KP-84/KP-88 learning materials, KP-92 per-user learning progress, KP-96 learning-material soft deletion, KP-100 mentorship scheduling, forum features, and KP-104 schedule/forum reads have local code. DB/RLS integration tests require an isolated Supabase instance.

## Feature Boundaries and KP-100 / KP-104

- Dependency direction: `app -> features -> components/lib`. Feature client-safe exports are in `features/<domain>/index.ts`; server operations are exposed through `features/<domain>/server.ts`.
- Mentorship owner: `features/mentorship/`.
- Booking API: `POST /api/mentorship/sessions`, Jobseeker only.
- Session API: `GET /api/mentorship/sessions`, participant-only for Jobseekers and Mentors; upcoming sessions are ordered first in `Asia/Jakarta`.
- Pages: `/mentorship/request` for Jobseekers and `/mentorship/sessions` for Jobseekers and Mentors.
- New requests are `pending` and visible to both participants on their dashboards. Availability defaults to weekdays 09:00-17:00 when a Mentor has no custom schedule; session slots are one hour.
- Forum owner: `features/forum/`. KP-104 uses `GET /api/forum/discussions/recent` for published message previews and links to `/komunitas/[id]`; existing forum RLS and `forum_author_names` remain the data boundary.
- Forum discussions appear alongside the mentorship schedule, not linked to individual sessions. No database migration or `forum_topic_id` was added.
- KP-100/KP-104 do not implement mentorship approval/status updates, cancellation, rescheduling, notes, or private session messaging.
- KP-92 adds `public.learning_progress`: a missing row means `not_started`, opening a published module records `in_progress`, and the learner marks `completed` explicitly. Admin may manage stored progress; completion does not imply a calculated score or percentage.
- Learning content updates require non-empty text and an http(s) URL. Admin writes use `/api/admin/learning/*`; learner activity uses `/api/learning/*/progress`.
- KP-96 archives learning materials with `deleted_at`/`deleted_by` and keeps `learning_progress` rows. Public catalogue/detail reads hide archived materials, while `/learning` shows the learner's own archived history with a status badge through a restricted RPC.

## Design

- Magenta direction.
- Primary color: `#A21CAF` (implemented in `app/globals.css`).
- Reference products: Glints, Duolingo, Jobstreet, LinkedIn, Jobseeker.
- Learn interaction patterns; do not copy branding/assets/layouts.

## Collaboration

- Jira: work status and assignment.
- GitHub: code and PR history.
- `docs/`: requirements and reviewed technical context.
- DeepSeek: coding agent.
- ChatGPT: context/review support.
- Repository push freeze has been lifted by the Project Owner. Normal branch-based collaboration is permitted.

## Important Unknowns

- Blind Profile field allowlist and identity reveal.
- Matching formula and weights.
- Affirmative-action implementation.
- Company/recruiter authorization.
- Learning progress scoring and certificate semantics; KP-92 defines only the three activity states and no percentage score.
- Assessment scoring/certificates.
- Mentorship messaging, approval/update, cancellation, rescheduling, and retention rules.
- Data deletion and retention.
- Final schema versus original proposal ERD.

See `docs/README.md` for the complete documentation index.
