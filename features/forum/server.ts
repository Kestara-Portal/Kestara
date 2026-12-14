// Server-only public surface. Imports the services and server views.
export * from "./index";
export * from "./service";
export * from "./read-service";
export * from "./actions";
export {
  default as ForumTopicCreateView,
  metadata as forumTopicCreateMetadata,
} from "./components/forum-topic-create-view";
export {
  default as ForumTopicListView,
  metadata as forumTopicListMetadata,
} from "./components/forum-topic-list-view";
export {
  default as ForumThreadView,
  metadata as forumThreadMetadata,
} from "./components/forum-thread-view";