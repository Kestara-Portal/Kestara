// Route shell only: the feature module owns the view, its data and its guards.
import { RecruiterApplicationsView, recruiterApplicationsMetadata } from "@/features/applications/server";

export { recruiterApplicationsMetadata as metadata };

export default RecruiterApplicationsView;
