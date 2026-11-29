// Route shell only: the feature module owns the view, its data and its guards.
import { DashboardView, dashboardMetadata } from "@/features/dashboard/server";

export { dashboardMetadata as metadata };

export default DashboardView;
