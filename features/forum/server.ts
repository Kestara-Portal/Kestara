// Server-only public surface. Imports the service and server views.
export * from "./index";
export * from "./service";
export {
  default as ForumTopicCreateView,
  metadata as forumTopicCreateMetadata,
} from "./components/forum-topic-create-view";