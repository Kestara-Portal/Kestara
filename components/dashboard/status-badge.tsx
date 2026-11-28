import { applicationStatusLabel } from "@/lib/services/application-dto";
import { applicationStatusTone } from "@/lib/services/dashboard-summary";
import type { ApplicationStatus } from "@/types/database";

const TONE_CLASSES = {
  positive: "border-emerald-200 bg-emerald-50 text-emerald-800",
  progress: "border-brand/30 bg-brand-soft text-brand-dark",
  neutral: "border-line bg-white text-muted",
} as const;

/**
 * Application status as a labelled chip. The label is always rendered, so the
 * state never depends on colour alone.
 */
export function ApplicationStatusBadge({ status }: { status: ApplicationStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${TONE_CLASSES[applicationStatusTone(status)]}`}
    >
      {applicationStatusLabel(status)}
    </span>
  );
}
