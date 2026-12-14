# Kestara — Frontend Architecture

> **Status:** Draft, reconciled with the current App Router and feature-module implementation
> **Current stack:** Next.js 16 App Router, React, TypeScript, Tailwind CSS
> **Note:** Check the installed package version and its local documentation before framework changes.

## 1. Responsibilities

The frontend is the Presentation Layer. It renders pages and collects user input. It must not be the only enforcement point for security or business rules.

## 2. Current Organization

The repository currently follows this structure. Keep domain UI and business logic inside its owning feature; do not move files across boundaries without an explicit architecture decision.

```text
app/
  api/
  mentorship/
features/
  <domain>/
    index.ts     # client-safe public entry
    server.ts    # server-only public entry
    components/
components/
  ui/
  brand/
  marketing/
lib/
  supabase/
  http/
  client/
  utils/
types/
```

Routes remain thin and delegate domain logic to `features/<domain>`. `components/` and `lib/` are domain-free. Cross-feature imports use only a feature's public entry.

## 3. Server and Client Components

- Prefer Server Components for data loading and non-interactive page composition.
- Use Client Components only where browser state, event handlers, or client-only APIs are needed.
- Keep server-only modules isolated from client imports.
- Never import service-role credentials into client code.
- Do not pass secrets or unnecessary PII into serialized props.

## 4. Data Access

- Use a request-aware Supabase server client for authenticated server operations.
- Use a browser client only for operations approved for direct browser access and protected by RLS.
- Keep data access and business logic out of visual components.
- Validate input on the server.
- Do not assume a hidden button is a security control.

## 5. Forms

- Define a schema for each meaningful form.
- Show field-level validation and submission errors.
- Disable duplicate submission while a request is pending.
- Do not show success until the server confirms persistence.
- Avoid leaking internal database errors to users.

## 6. Routing and Role Experience

- Group routes by public/authenticated/dashboard context as appropriate.
- Role-based navigation is a UX feature; server/database authorization is still mandatory.
- Redirect unauthorized users safely without exposing whether sensitive records exist.
- Role-aware navigation is UX only; page and API handlers must enforce access on the server.

### Implemented mentorship and forum-read routes (KP-100 / KP-104)

| Route | Owner | Access |
|---|---|---|
| `/mentorship/request` | `features/mentorship` | Jobseeker; form displays active mentors and their weekly availability |
| `/mentorship/sessions` | `features/mentorship` | Participating Jobseeker or Mentor; upcoming sessions first and latest forum discussion previews |
| `GET /api/mentorship/sessions` | `features/mentorship` | Authenticated Jobseeker or Mentor; only sessions involving the current user, upcoming first |
| `POST /api/mentorship/sessions` | `features/mentorship` | Authenticated Jobseeker; creates a `pending` request |
| `GET /api/forum/discussions/recent` | `features/forum` | Authenticated users; latest published post previews and topic metadata |
| `GET /api/forum/topics/[id]` | `features/forum` | Authenticated users; published topic and replies |

Session reads use a participant-scoped Supabase RPC and are sorted with upcoming appointments first in the platform display timezone (`Asia/Jakarta`). Forum previews use the existing published-content RLS and author-name RPC, and link to the existing thread reader. They are community discussions shown alongside schedules, not messages linked to an individual mentorship session.

## 7. UI States

Every page that depends on remote data should implement loading, empty, error, and success states. Long lists should support pagination or bounded loading.

## 8. Performance and Accessibility

- Optimize images and media.
- Avoid unnecessary client-side JavaScript.
- Use semantic markup, keyboard navigation, labels, and visible focus.
- Respect reduced-motion preferences.
- Test responsive behavior across mobile, tablet, and desktop.

## 9. Dependency and Version Discipline

- Inspect `package.json` and lockfile before installing packages.
- Use documentation matching installed versions.
- Do not blindly upgrade Next.js, React, Tailwind, or Supabase packages.
- Check locally installed Next.js docs if available, following `AGENTS.md`.
