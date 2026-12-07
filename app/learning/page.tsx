// Route shell only: the feature module owns the view, its data and its guards.
import { LearningCatalogueView, learningCatalogueMetadata } from "@/features/learning/server";

export { learningCatalogueMetadata as metadata };

// Reads the session cookie, the query string and the database per request.
export default function LearningPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string }>;
}) {
  return <LearningCatalogueView searchParams={searchParams} />;
}
