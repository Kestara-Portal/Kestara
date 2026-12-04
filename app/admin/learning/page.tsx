// Route shell only: the feature module owns the view, its data and its guards.
import { LearningAdminView, learningAdminMetadata } from "@/features/learning/server";

export { learningAdminMetadata as metadata };

export default LearningAdminView;
