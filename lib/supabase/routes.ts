/**
 * Path rules for the proxy, kept in a module with no Next.js or Supabase import
 * so they can be unit tested without a request context.
 */

/** Routes that require a session. */
const PROTECTED_PREFIXES = [
  "/jobs/new",
  "/dashboard",
  "/admin",
  "/recruiter",
  "/komunitas",
  "/assessments",
] as const;
const PROTECTED_EXACT = ["/profile"] as const;

/**
 * `/lowongan` and `/jobs/[id]` are public on purpose: a visitor browses
 * vacancies before signing up. Applying, the profile, the dashboard, the
 * recruiter console and the admin console still require a session.
 */
export function isProtectedPath(path: string): boolean {
  if (PROTECTED_EXACT.some((exact) => path === exact)) return true;
  return PROTECTED_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`),
  );
}

const JOB_DETAIL_PATH = /^\/jobs\/([^/]+)$/;

export const JOB_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The id addressed by a `/jobs/[id]` path, or `null` for any other path.
 * `/jobs/new` is the recruiter form, not a vacancy, so it is excluded.
 */
export function jobDetailSegment(path: string): string | null {
  const match = JOB_DETAIL_PATH.exec(path);
  if (!match) return null;
  const segment = match[1];
  if (!segment || segment === "new") return null;
  return segment;
}
