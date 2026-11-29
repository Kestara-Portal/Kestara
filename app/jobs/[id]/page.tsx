// Route shell only: the feature module owns the view, its data and its guards.
import { JobDetailView } from "@/features/vacancies/server";


// Reads the session cookie and the database per request; not prerenderable.
export const instant = false;

export default JobDetailView;
