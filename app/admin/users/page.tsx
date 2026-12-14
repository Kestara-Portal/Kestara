// Route shell only: the feature module owns the view, its data and its guards.
import { UserManagementView, userManagementMetadata } from "@/features/admin/server";

export { userManagementMetadata as metadata };

export default UserManagementView;
