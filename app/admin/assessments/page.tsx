// Route shell only: the feature module owns the view, its data, and its guards.
import { AssessmentAdminView, assessmentAdminMetadata } from "@/features/assessments/server";

export { assessmentAdminMetadata as metadata };

export default AssessmentAdminView;
