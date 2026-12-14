// Route shell only: the feature module owns the view, its data and its guards.
import { LearningEditView, learningEditMetadata } from "@/features/learning/server";

export { learningEditMetadata as metadata };

// The edit segment resolves `params` before the view streams; blocking here
// keeps the route from failing prerender-time validation.
export const instant = false;

export default async function LearningEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <LearningEditView materialId={id} />;
}
