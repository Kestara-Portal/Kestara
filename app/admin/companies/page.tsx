// Route shell only: the feature module owns the view, its data and its guards.
import { AdminCompaniesView, adminCompaniesMetadata } from "@/features/companies/server";

export { adminCompaniesMetadata as metadata };

export default AdminCompaniesView;
