// Server-only public surface. Imports the services and server views.
export * from "./index";
export * from "./service";
export * from "./read-service";
export {
  default as ForumTopicCreateView,
  metadata as forumTopicCreateMetadata,
} from "./components/forum-topic-create-view";