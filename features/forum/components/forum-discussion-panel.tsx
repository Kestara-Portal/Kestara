"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { apiRequest } from "@/lib/client/api";

import {
  FORUM_DISCUSSION_PREVIEW_DEFAULT_LIMIT,
  forumAuthorLabel,
  type ForumDiscussionPreview,
} from "../dto";
import { formatForumDate } from "../format";

export function ForumDiscussionList({
  discussions,
}: {
  discussions: ForumDiscussionPreview[];
}) {
  if (discussions.length === 0) {
    return (
      <EmptyState
        title="Belum ada diskusi terbaru"
        description="Topik dan pesan forum yang dipublikasikan akan muncul di sini."
      />
    );
  }

  return (
    <ul className="space-y-3">
      {discussions.map(({ topic, latestPost }) => {
        const postDate = formatForumDate(latestPost.createdAt);
        return (
          <li key={topic.id}>
            <article className="rounded-[14px] border border-line bg-white p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className="font-semibold text-foreground">{topic.title}</h3>
                {topic.category ? (
                  <span className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-medium text-brand-dark">
                    {topic.category}
                  </span>
                ) : null}
              </div>
              <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm leading-6 text-muted">
                {latestPost.body}
              </p>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted">
                  {forumAuthorLabel(latestPost.authorName)}
                  {postDate ? ` · ${postDate}` : ""}
                </p>
                <Link
                  href={`/komunitas/${topic.id}`}
                  className="inline-flex min-h-11 items-center rounded-sm text-sm font-semibold text-brand underline decoration-brand/40 underline-offset-4 transition-colors hover:text-brand-dark hover:decoration-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  Baca diskusi
                </Link>
              </div>
            </article>
          </li>
        );
      })}
    </ul>
  );
}

export function ForumDiscussionPanel() {
  const [discussions, setDiscussions] = useState<ForumDiscussionPreview[] | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setErrorMessage("");
      const response = await apiRequest<ForumDiscussionPreview[]>(
        `/api/forum/discussions/recent?limit=${FORUM_DISCUSSION_PREVIEW_DEFAULT_LIMIT}`,
        { method: "GET" },
      );
      if (cancelled) return;

      if (!response.ok) {
        setDiscussions(null);
        setErrorMessage(response.message);
        return;
      }

      setDiscussions(response.data);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [retry]);

  return (
    <section aria-labelledby="forum-discussions-heading" className="space-y-3">
      <div>
        <h2 id="forum-discussions-heading" className="text-lg font-semibold text-foreground">
          Diskusi terbaru
        </h2>
        <p className="mt-0.5 text-sm text-muted">
          Baca pesan terbaru dari topik komunitas Kestara.
        </p>
      </div>
      {errorMessage ? (
        <div className="space-y-3">
          <Alert tone="error">{errorMessage}</Alert>
          <Button type="button" variant="secondary" onClick={() => setRetry((value) => value + 1)}>
            Coba lagi
          </Button>
        </div>
      ) : discussions === null ? (
        <div className="space-y-3" aria-busy="true" aria-live="polite">
          <p className="sr-only">Memuat diskusi terbaru.</p>
          {[0, 1].map((item) => (
            <div key={item} className="h-32 animate-pulse rounded-[14px] bg-brand-soft" />
          ))}
        </div>
      ) : (
        <ForumDiscussionList discussions={discussions} />
      )}
      <Link
        href="/komunitas"
        className="inline-flex min-h-11 items-center text-sm font-semibold text-brand underline decoration-brand/40 underline-offset-4 transition-colors hover:text-brand-dark hover:decoration-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        Buka komunitas
      </Link>
    </section>
  );
}
