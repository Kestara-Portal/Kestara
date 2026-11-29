// Route shell only: the feature module owns the view, its data and its guards.
import { VacancyListView, vacancyListMetadata } from "@/features/vacancies/server";

export { vacancyListMetadata as metadata };

// Reads the session cookie and the database per request; not prerenderable.
export const instant = false;

export default VacancyListView;
