// Route shell only: the feature module owns the view, its data and its guards.
import { ForumTopicCreateView, forumTopicCreateMetadata } from "@/features/forum/server";

export { forumTopicCreateMetadata as metadata };

// Reads the session cookie and the database per request; not prerenderable.
export const instant = false;

export default ForumTopicCreateView;