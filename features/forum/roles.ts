/**
 * Role yang boleh menulis di forum. Admin tidak termasuk: di matriks RLS
 * (docs/database/rls-policies.md) peran admin di forum adalah moderasi.
 */
export const FORUM_WRITER_ROLES = ["jobseeker", "mentor", "recruiter"] as const;

export function canWriteForum(role: string): boolean {
  return (FORUM_WRITER_ROLES as readonly string[]).includes(role);
}