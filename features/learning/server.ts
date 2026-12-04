// Server-only public surface. Imports services, actions and server views.
export * from "./index";
export * from "./service";
export * from "./read-service";
export * from "./actions";
export {
  default as LearningAdminView,
  metadata as learningAdminMetadata,
} from "./components/learning-admin-view";
export {
  default as LearningEditView,
  metadata as learningEditMetadata,
} from "./components/learning-edit-view";
export {
  default as LearningCatalogueView,
  metadata as learningCatalogueMetadata,
} from "./components/learning-catalogue-view";
export {
  default as LearningDetailView,
  metadata as learningDetailMetadata,
} from "./components/learning-detail-view";
