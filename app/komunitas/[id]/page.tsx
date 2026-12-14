// Route shell only: the feature module owns the view, its data and its guards.
import { ForumThreadView, forumThreadMetadata } from "@/features/forum/server";

export { forumThreadMetadata as metadata };

// Reads the session cookie and the database per request; not prerenderable.
export const instant = false;

export default async function ForumThreadPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ForumThreadView topicId={id} />;
}