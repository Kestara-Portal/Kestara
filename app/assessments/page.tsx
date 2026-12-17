// Route shell only: the feature module owns the view, its data, and its guards.
import {
  AssessmentCatalogueView,
  assessmentCatalogueMetadata,
} from "@/features/assessments/server";

export { assessmentCatalogueMetadata as metadata };

export default function AssessmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string }>;
}) {
  return <AssessmentCatalogueView searchParams={searchParams} />;
}
