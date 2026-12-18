// Server-only public surface. Imports services, actions, and server views.
export * from "./index";
export * from "./service";
export * from "./read-service";
export * from "./actions";
export {
  default as AssessmentAdminView,
  metadata as assessmentAdminMetadata,
} from "./components/assessment-admin-view";
export {
  default as AssessmentCatalogueView,
  metadata as assessmentCatalogueMetadata,
} from "./components/assessment-catalogue-view";
export {
  default as AssessmentDetailView,
  metadata as assessmentDetailMetadata,
} from "./components/assessment-detail-view";
