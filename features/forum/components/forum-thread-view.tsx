import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { AppShell, getCurrentUser } from "@/features/auth/server";
import { AppError } from "@/lib/utils/errors";

import { forumAuthorLabel, type ForumPostView, type ForumThread } from "../dto";
import { formatForumDate } from "../format";
import { getForumThread } from "../read-service";
import { ForumPostCard } from "./forum-post-card";

export const metadata: Metadata = {
  title: "Topik Diskusi",
};

const ACTIVE_PATH = "/komunitas";

function BackLink() {
  return (
    <Link
      href="/komunitas"
      className="mb-4 inline-block text-sm text-muted hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
    >
      ← Kembali ke komunitas
    </Link>
  );
}

/**
 * Balasan pada topik ini masih hanya-baca di PBI ini: penyuntingan balasan
 * ditangani terpisah di KP-128.
 */
function PostCard({ post }: { post: ForumPostView }) {
  const date = formatForumDate(post.createdAt);

  return (
    <article className="rounded-[14px] border border-line bg-white p-5">
      <p className="text-sm font-semibold text-foreground">{forumAuthorLabel(post.authorName)}</p>
      {date ? <p className="text-xs text-muted">{date}</p> : null}
      <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-foreground">{post.body}</p>
    </article>
  );
}

export default async function ForumThreadView({ topicId }: { topicId: string }) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/auth/login");
  }

  let thread: ForumThread | null = null;
  try {
    thread = await getForumThread(topicId, user.id);
  } catch (error) {
    if (error instanceof AppError && error.status === 404) {
      notFound();
    }
  }

  if (!thread) {
    return (
      <AppShell user={user} title="Topik Diskusi" activePath={ACTIVE_PATH}>
        <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
          <BackLink />
          <Alert tone="error">Topik belum dapat dimuat. Coba muat ulang halaman.</Alert>
        </main>
      </AppShell>
    );
  }

  const opener = thread.posts.find((post) => post.parentPostId === null) ?? null;
  const replies = thread.posts.filter((post) => post !== opener);
  const topicDate = formatForumDate(thread.topic.createdAt);

  return (
    <AppShell user={user} title="Topik Diskusi" activePath={ACTIVE_PATH}>
      <main className="mx-auto w-full max-w-3xl space-y-6 px-4 py-8 sm:px-6">
        <div>
          <BackLink />
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              {thread.topic.title}
            </h1>
            {thread.topic.category ? (
              <span className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-medium text-brand-dark">
                {thread.topic.category}
              </span>
            ) : null}
          </div>
          <p className="mt-2 text-sm text-muted">
            {forumAuthorLabel(thread.topic.authorName)}
            {topicDate ? ` · ${topicDate}` : ""}
          </p>
        </div>

        {opener ? <ForumPostCard post={opener} /> : null}

        {thread.truncated ? (
          <Alert tone="info">
            Menampilkan {thread.posts.length} dari {thread.totalPosts} postingan.
          </Alert>
        ) : null}

        <section aria-labelledby="forum-replies-title" className="space-y-3">
          <h2 id="forum-replies-title" className="text-lg font-semibold text-foreground">
            Balasan
          </h2>
          {replies.length === 0 ? (
            <EmptyState
              title="Belum ada balasan pada topik ini"
              description="Balasan pada topik ini akan muncul di sini."
            />
          ) : (
            replies.map((post) => <PostCard key={post.id} post={post} />)
          )}
        </section>
      </main>
    </AppShell>
  );
}