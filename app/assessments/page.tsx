// Route shell only: the feature module owns the view, its data, and its guards.
import {
  CandidateAssessmentsView,
  candidateAssessmentsMetadata,
} from "@/features/assessments/server";

export { candidateAssessmentsMetadata as metadata };

export default CandidateAssessmentsView;
