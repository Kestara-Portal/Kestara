"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import type { PublicVacancy, VacancyPage } from "@/lib/vacancies/public-list";

const PAGE_SIZE = 6;
const MAX_PAGE_BUTTONS = 7;

function formatDate(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Windowed page numbers so a long list does not render hundreds of buttons. */
function pageWindow(current: number, totalPages: number): number[] {
  if (totalPages <= MAX_PAGE_BUTTONS) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const half = Math.floor(MAX_PAGE_BUTTONS / 2);
  const start = Math.min(Math.max(1, current - half), totalPages - MAX_PAGE_BUTTONS + 1);
  return Array.from({ length: MAX_PAGE_BUTTONS }, (_, i) => start + i);
}

function VacancyCard({ vacancy }: { vacancy: PublicVacancy }) {
  const postedAt = formatDate(vacancy.postedAt);

  return (
    <article className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5">
      <div>
        <h2 className="text-base font-bold text-slate-900">{vacancy.title}</h2>
        <p className="text-sm text-slate-600">
          {vacancy.companyName ?? (
            <span className="text-slate-500">Perusahaan tidak dicantumkan</span>
          )}
        </p>
      </div>

      <div className="flex flex-wrap gap-2 text-xs">
        {vacancy.location && (
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">
            {vacancy.location}
          </span>
        )}
        {vacancy.employmentType && (
          <span className="rounded-full bg-brand-soft px-2.5 py-1 font-medium text-brand-dark">
            {vacancy.employmentType}
          </span>
        )}
      </div>

      <div className="mt-auto flex items-center justify-between gap-3 pt-2">
        <span className="text-xs text-slate-500">
          {postedAt ? `Diposting ${postedAt}` : "Tanggal posting tidak tersedia"}
        </span>
        <Link
          href={`/jobs/${vacancy.id}`}
          aria-label={`Lihat lowongan ${vacancy.title}`}
          className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          Lihat lowongan
        </Link>
      </div>
    </article>
  );
}

export function VacancyList() {
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<VacancyPage | null>(null);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [errorMessage, setErrorMessage] = useState("");
  const [retry, setRetry] = useState(0);

  const goToPage = useCallback((next: number) => {
    setPage(next);
  }, []);

  const retryLoad = useCallback(() => {
    setRetry((n) => n + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      setStatus("loading");

      try {
        const response = await fetch(`/api/lowongan?page=${page}&limit=${PAGE_SIZE}`, {
          signal: controller.signal,
        });
        const payload = await response.json().catch(() => null);

        if (!response.ok) {
          setResult(null);
          setErrorMessage(
            payload?.error?.message ?? "Daftar lowongan gagal dimuat dari server.",
          );
          setStatus("error");
          return;
        }

        setResult(payload as VacancyPage);
        setStatus("ok");
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
        setResult(null);
        setErrorMessage("Tidak dapat menghubungi server. Periksa koneksi lalu coba lagi.");
        setStatus("error");
      }
    }

    void load();
    return () => controller.abort();
  }, [page, retry]);

  if (status === "error") {
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-6">
        <p className="text-sm font-semibold text-red-800">Lowongan gagal dimuat</p>
        <p className="mt-1 text-sm text-red-700">{errorMessage}</p>
        <button
          type="button"
          onClick={retryLoad}
          className="mt-3 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-sm font-semibold text-red-800 transition hover:bg-red-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
        >
          Coba lagi
        </button>
      </div>
    );
  }

  if (status === "loading" && !result) {
    return (
      <div className="grid gap-4 md:grid-cols-2" aria-busy="true" aria-live="polite">
        <p className="sr-only">Memuat daftar lowongan.</p>
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-36 animate-pulse rounded-xl bg-slate-200" />
        ))}
      </div>
    );
  }

  if (!result || result.total === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
        <h2 className="text-base font-semibold text-slate-900">Belum ada lowongan</h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
          Belum ada lowongan yang dipublikasikan. Lowongan akan muncul di sini setelah
          rekruter memublikasikannya.
        </p>
      </div>
    );
  }

  const firstRow = (result.page - 1) * result.limit + 1;
  const lastRow = Math.min(result.page * result.limit, result.total);

  return (
    <section className="space-y-5">
      <p className="text-sm text-slate-600">
        Menampilkan {firstRow} sampai {lastRow} dari {result.total} lowongan
      </p>

      <div className={`grid gap-4 md:grid-cols-2 ${status === "loading" ? "opacity-60" : ""}`}>
        {result.data.map((vacancy) => (
          <VacancyCard key={vacancy.id} vacancy={vacancy} />
        ))}
      </div>

      {result.totalPages > 1 && (
        <nav
          className="flex flex-wrap items-center justify-center gap-2"
          aria-label="Penomoran halaman"
        >
          <button
            type="button"
            onClick={() => goToPage(result.page - 1)}
            disabled={result.page <= 1}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            Sebelumnya
          </button>

          {pageWindow(result.page, result.totalPages).map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => goToPage(n)}
              aria-current={n === result.page ? "page" : undefined}
              aria-label={`Halaman ${n}`}
              className={`h-9 w-9 rounded-lg border text-sm transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                n === result.page
                  ? "border-brand bg-brand font-semibold text-white"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              {n}
            </button>
          ))}

          <button
            type="button"
            onClick={() => goToPage(result.page + 1)}
            disabled={result.page >= result.totalPages}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            Berikutnya
          </button>
        </nav>
      )}
    </section>
  );
}
