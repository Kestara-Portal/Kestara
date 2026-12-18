// Route shell only: the feature module owns the view, its data, and its guards.
import {
  CandidateAssessmentTakeView,
  candidateAssessmentTakeMetadata,
} from "@/features/assessments/server";

export { candidateAssessmentTakeMetadata as metadata };

// The detail segment resolves `params` before the view streams; blocking here
// keeps the route from failing prerender-time validation.
export const instant = false;

export default async function AssessmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <CandidateAssessmentTakeView assessmentId={id} />;
}
