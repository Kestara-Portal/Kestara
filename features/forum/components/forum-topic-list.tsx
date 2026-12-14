"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { apiRequest } from "@/lib/client/api";

import {
  FORUM_TOPIC_PAGE_SIZE,
  forumAuthorLabel,
  type ForumTopicPage,
  type ForumTopicSummary,
} from "../dto";
import { formatForumDate } from "../format";

function TopicCard({ topic }: { topic: ForumTopicSummary }) {
  const date = formatForumDate(topic.createdAt);

  return (
    <li>
      <Link
        href={`/komunitas/${topic.id}`}
        className="block rounded-[14px] border border-line bg-white p-5 transition hover:border-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h2 className="text-base font-bold text-foreground">{topic.title}</h2>
          {topic.category ? (
            <span className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-medium text-brand-dark">
              {topic.category}
            </span>
          ) : null}
        </div>
        <p className="mt-2 text-sm text-muted">
          {forumAuthorLabel(topic.authorName)}
          {date ? ` · ${date}` : ""}
        </p>
      </Link>
    </li>
  );
}

export function ForumTopicList() {
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<ForumTopicPage | null>(null);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [errorMessage, setErrorMessage] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setStatus("loading");

      const response = await apiRequest<ForumTopicPage>(
        `/api/forum/topics?page=${page}&limit=${FORUM_TOPIC_PAGE_SIZE}`,
        { method: "GET" },
      );
      if (cancelled) return;

      if (!response.ok) {
        setResult(null);
        setErrorMessage(response.message);
        setStatus("error");
        return;
      }

      setResult(response.data);
      setStatus("ok");
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [page, retry]);

  if (status === "error") {
    return (
      <div className="space-y-3">
        <Alert tone="error">{errorMessage}</Alert>
        <Button type="button" variant="secondary" onClick={() => setRetry((n) => n + 1)}>
          Coba lagi
        </Button>
      </div>
    );
  }

  if (status === "loading" && !result) {
    return (
      <div className="space-y-3" aria-busy="true" aria-live="polite">
        <p className="sr-only">Memuat daftar topik.</p>
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-[14px] bg-brand-soft" />
        ))}
      </div>
    );
  }

  if (!result || result.total === 0) {
    return (
      <EmptyState
        title="Belum ada topik diskusi"
        description="Topik yang dipublikasikan anggota komunitas akan muncul di sini."
      />
    );
  }

  const firstRow = (result.page - 1) * result.limit + 1;
  const lastRow = Math.min(result.page * result.limit, result.total);

  return (
    <section className="space-y-4">
      <p className="text-sm text-muted">
        Menampilkan {firstRow} sampai {lastRow} dari {result.total} topik
      </p>

      <ul className={`space-y-3 ${status === "loading" ? "opacity-60" : ""}`}>
        {result.data.map((topic) => (
          <TopicCard key={topic.id} topic={topic} />
        ))}
      </ul>

      {result.totalPages > 1 ? (
        <nav
          className="flex flex-wrap items-center justify-center gap-3"
          aria-label="Penomoran halaman"
        >
          <Button
            type="button"
            variant="secondary"
            disabled={result.page <= 1}
            onClick={() => setPage(result.page - 1)}
          >
            Sebelumnya
          </Button>
          <span className="text-sm text-muted">
            Halaman {result.page} dari {result.totalPages}
          </span>
          <Button
            type="button"
            variant="secondary"
            disabled={result.page >= result.totalPages}
            onClick={() => setPage(result.page + 1)}
          >
            Berikutnya
          </Button>
        </nav>
      ) : null}
    </section>
  );
}