/**
 * Stable, non-identifying code shown to recruiters while blind screening is
 * active. Derived from the account id so the same candidate keeps the same code
 * across the applications of one company, without exposing the id itself.
 *
 * Pure and free of server imports: used by both the screening service and the
 * recruiter application list.
 */
export function maskedCandidateCode(applicantId: string): string {
  const clean = (applicantId || "").replace(/[^a-zA-Z0-9]/g, "").slice(0, 6).toUpperCase();
  return `Kandidat #${clean.padEnd(6, "X")}`;
}
