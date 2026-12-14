// Route shell only: the feature module owns the view, its data and its guards.
import { LearningDetailView, learningDetailMetadata } from "@/features/learning/server";

export { learningDetailMetadata as metadata };

// The detail segment resolves `params` before the view streams; blocking here
// keeps the route from failing prerender-time validation.
export const instant = false;

export default async function LearningDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <LearningDetailView materialId={id} />;
}
