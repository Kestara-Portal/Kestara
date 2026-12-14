// Route shell only: the feature module owns the view, its data and its guards.
import { ProfileView, profileMetadata } from "@/features/profile/server";

export { profileMetadata as metadata };

export default ProfileView;
