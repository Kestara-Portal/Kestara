// Route shell only: the feature module owns the view, its data and its guards.
import { ForumTopicListView, forumTopicListMetadata } from "@/features/forum/server";

export { forumTopicListMetadata as metadata };

// Reads the session cookie per request; not prerenderable.
export const instant = false;

export default ForumTopicListView;