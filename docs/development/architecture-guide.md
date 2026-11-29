# Architecture Guide (Development Foundation)

Kestara follows the Three-Tier Architecture. Keep responsibilities separated.

## Layers

### Presentation Layer: `app/`, `components/`
- Next.js App Router pages/layouts, React components, forms, UI states.
- `app/` route files stay thin: they resolve params and re-export or render a view owned by `features/<domain>`.
- Client-side validation for UX only; not a security boundary.
- No secrets, no service-role key, no privileged queries.

### Application Layer: `features/`, `lib/`, `app/**/route.ts`, server actions
- `features/<domain>/*`: use cases, services, validation, constants, DTOs and feature UI (see `AGENTS.md` for the domain map).
- `lib/supabase/*`: Supabase clients (browser/server/admin/proxy).
- `lib/http/*`: standard API response envelope.
- `lib/client/*`: browser fetch helper.
- `lib/utils/*`: shared error types.
- `lib/validations/shared.ts`, `zod-helpers.ts`: cross-feature validation helpers.
- Route handlers / server actions validate input and enforce authorization.
- `lib/` never imports `features/`; cross-feature reuse goes through `features/<domain>/index.ts`.

### Data Layer: `supabase/`
- `supabase/migrations/*.sql`: versioned schema, RLS, functions, storage policies.
- `supabase/seed.sql`: safe synthetic seed.
- Database enforces constraints + RLS as the final boundary.

## Directory structure

```
app/                  Next.js App Router (thin route files)
  auth/               Supabase auth routes (new, coexists with legacy)
  api/                legacy NextAuth route (kept during migration)
components/           generic UI: ui/, layout/, brand/, marketing/
features/             domain modules: auth, vacancies, applications,
                      blind-screening, companies, profile, dashboard, admin
lib/
  client/             browser fetch helper
  http/               API response helpers
  supabase/           clients + proxy helper
  utils/              shared error types
  validations/        cross-feature validation helpers
types/                shared TypeScript types
tests/unit/           Vitest unit tests
scripts/              provisioning, seeding, RLS checks
supabase/             migrations, seed, config, (tests)
docs/                 project + developer documentation
```

## Conventions

- **Files:** kebab-case for modules; `page.tsx`/`route.ts` per Next.js.
- **Components:** PascalCase, one primary export per file.
- **Functions:** camelCase; server actions end with `Action`.
- **Errors:** expected errors → `AppError` (`lib/utils/errors.ts`); never leak DB errors.
- **API responses:** `jsonOk` / `jsonError` (`lib/http/responses.ts`).
- **Validation:** server-side validation in `features/<domain>/validations.ts` before any DB write.
- **Authorization:** `requireUser` / `requireRole` in the application layer, plus RLS in the database.
- **Types:** shared row/domain types in `types/`.
- **Env:** public vars `NEXT_PUBLIC_*`; secrets server-only.

## Legacy coexistence

MySQL + Prisma + NextAuth remain until the Supabase replacement is verified. Do not delete legacy code or dependencies during foundation work.
