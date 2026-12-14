<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Kestara

Inclusive career and recruitment platform. Next.js 16 App Router, Supabase (Postgres, Auth, Storage, RLS). Roles: `jobseeker`, `mentor`, `recruiter`, `admin`. Public registration covers the first three only; admin accounts are provisioned with `npm run provision:admin`.

## Architecture

| Path | Holds | Rule |
| --- | --- | --- |
| `app/` | Routes, layouts, API handlers | Thin. Resolve params, then render a view from `features/<domain>`. No business rules, no domain queries. |
| `features/<domain>/` | `index.ts` (client-safe entry), `server.ts` (server entry), services, validations, dto, constants, `components/` | The only home for domain logic and feature UI. Everything else in the directory is private. |
| `components/` | `ui/`, `brand/`, `marketing/` | Domain free. Never imports `@/features` or `@/app`. |
| `lib/` | `supabase/`, `http/`, `client/`, `utils/`, shared `validations/` | Infrastructure. Never imports `@/features` or `@/app`. |
| `types/` | Shared row and domain types | |
| `supabase/migrations/` | Schema, RLS, grants, storage policies | Source of truth for the database. |
| `tests/unit/` | Vitest, node environment | `architecture-boundaries.test.ts` enforces the rules below. |

Dependency direction is `app -> features -> components/lib`. Three strict rules:

1. **Downward only.** `features/`, `components/` and `lib/` must not import `@/app`. `lib/` and `components/` must not import `@/features` at all: domain-aware code belongs in the owning feature.
2. **Public entries only.** Import a feature as `@/features/<domain>` (client safe) or `@/features/<domain>/server` (adds services, deps and server views). Deep paths like `@/features/profile/validations` are private, and a feature reaches its own modules by relative path, never through its own entry.
3. **Thin routes and handlers.** `app/**` owns routing, params and the HTTP envelope, and delegates every rule and query to a feature. Server code imports the `/server` entry; client components import the plain entry, which never re-exports `next/headers` code.

Enforced by `eslint.config.mjs` (no-restricted-imports) and `tests/unit/architecture-boundaries.test.ts` (resolved-import graph plus a feature cycle check). Both fail on violation.

## Feature map

| Feature | Owns |
| --- | --- |
| `features/auth` | Session and role guards, roles, server actions, auth validation, login and register views, app shell and site header |
| `features/vacancies` | Vacancy service and deps, job close and delete, public vacancy list, vacancy and job validation, create/detail/edit UI, landing vacancy preview, recruiter company lookup |
| `features/applications` | Apply, withdraw and status service, status constants, DTOs, candidate code, apply button, jobseeker and recruiter application views |
| `features/blind-screening` | Blind profile sanitising and scoring, skill match, recruiter screening UI |
| `features/companies` | Company service and deps (membership, authorization), validation, admin company UI, register and edit forms |
| `features/profile` | Profile, skills and portfolio service, DTOs, validation, storage paths, profile UI |
| `features/dashboard` | Role overview aggregation, summary helpers, dashboard views, stat and status components |
| `features/mentorship` | Mentor availability, mentorship scheduling and session views for jobseekers and mentors |
| `features/learning` | Learning content and progress services, validations, Admin management, and jobseeker learning views |
| `features/forum` | Published community topics and posts, forum reads, author display names, and discussion previews |
| `features/admin` | Admin user actions, account status validation, provisioning, user management UI |

## Routes

| Route | Owner |
| --- | --- |
| `/` | `app/page.tsx` plus `components/marketing/*` |
| `/lowongan`, `/jobs/[id]`, `/jobs/new` | `features/vacancies` |
| `/dashboard` | `features/dashboard` |
| `/mentorship/request`, `/mentorship/sessions` | `features/mentorship` |
| `/learning`, `/learning/[id]`, `/admin/learning/*` | `features/learning` |
| `/komunitas`, `/komunitas/[id]` | `features/forum` |
| `/profile` | `features/profile` |
| `/dashboard/jobseeker/applications`, `/recruiter/applications` | `features/applications` |
| `/recruiter/applicants/[jobId]` | `features/blind-screening` |
| `/dashboard/recruiter/vacancies/[id]/edit` | `features/vacancies` |
| `/dashboard/company/register`, `/dashboard/company/[id]/edit` | `features/companies` |
| `/admin/users`, `/admin/hapus-akun` | `features/admin` |
| `/admin/companies` | `features/companies` |
| `/auth/login`, `/auth/register`, `/auth/callback`, `/auth/logout` | `features/auth` |
| `/api/applications/*`, `/api/recruiter/jobs/*` | `features/applications`, `features/blind-screening` |
| `/api/mentorship/sessions` | `features/mentorship` |
| `/api/learning/*`, `/api/admin/learning/*` | `features/learning` |
| `/api/forum/topics/*`, `/api/forum/discussions/recent` | `features/forum` |
| `/api/jobs/*`, `/api/lowongan`, `/api/vacancies/*` | `features/vacancies` |
| `/api/companies/*` | `features/companies` |
| `/api/profile/*` | `features/profile` |

## Guardrails

**Database and RLS**
- Never run a remote migration (`supabase db push`, `db reset`, destructive SQL) without explicit owner approval in the current message.
- Schema changes are a new versioned file in `supabase/migrations/`. Never edit an applied migration.
- Read through the caller's session client so RLS and company scoping apply. The service-role client is server only, narrowly scoped, never used for normal reads.
- Respect column-level grants and company-scoped RLS: a member sees only their company's rows.
- Private files (CVs, affirmation documents) never go in a public bucket.
- Blind screening anonymises at the server or database boundary. Never hide identity fields with CSS or client filtering.

**UI and anti-slop**
- No fabricated content: no invented metrics, testimonials, companies, people, or placeholder rows dressed as real data. An empty state beats a fake one.
- No em dashes in UI copy or documentation. Use commas, periods, colons, or parentheses.
- Magenta `#A21CAF` is the brand primary. Palette, type and component rules live in `docs/design/`.
- Every data view ships empty, loading and error states. Keyboard reachable, visible focus, labelled inputs, 44px tap targets.

**Roles and secrets**
- Never let a user set or promote their own role through registration, profile fields, or metadata.
- No `.env*` contents, tokens, or service-role keys in code, logs, docs, or `NEXT_PUBLIC_*`.
- Missing Supabase env? Run `npm run env:pull` (reads the keys from the linked project into `.env.local`). Never ask a teammate for the file, never paste it into chat, never commit `.env.local` or `.env.admin-credentials`.

**Git**
- Never `git commit`, `git push`, force-push, or rewrite history unless the user asks for it in that message.
- Work on a branch named after the Jira key. One module is one Epic; each CRUD operation is its own PBI.

**Before reporting done**
- Run `npx tsc --noEmit`, `npm run lint`, `npm run test`, `npm run build` and report the actual result.

## Deeper docs

`docs/README.md` is the index. `docs/design/` for palette and UI rules, `docs/architecture/` for the tiers, `docs/database/rls-policies.md` for policies, `docs/development/` for workflow and testing, `supabase/migrations/` for the real schema. Do not duplicate their content here.

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, from this file's directory run `npx --no-install next internal agent-feedback-instructions` once without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->
