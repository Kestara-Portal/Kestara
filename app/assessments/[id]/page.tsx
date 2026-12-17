// Route shell only: the feature module owns the view, its data, and its guards.
import { AssessmentDetailView, assessmentDetailMetadata } from "@/features/assessments/server";

export { assessmentDetailMetadata as metadata };

export const instant = false;

export default async function AssessmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <AssessmentDetailView assessmentId={id} />;
}
