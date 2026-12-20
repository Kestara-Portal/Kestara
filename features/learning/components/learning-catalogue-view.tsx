import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { IconBookOpen } from "@/components/ui/icons";
import { inputClasses } from "@/components/ui/form-field";
import { AppShell } from "@/features/auth/server";
import { getCurrentUser } from "@/features/auth/server";
import { AppError } from "@/lib/utils/errors";

import {
  contentTypeLabel,
  durationLabel,
  formatLearningDate,
  learningProgressLabel,
  type LearningCatalogue,
  type LearningHistoryEntry,
  type LearningMaterialSummary,
} from "../dto";
import { getMyLearningHistory, getPublishedMaterials } from "../read-service";

export const metadata: Metadata = {
  title: "Materi Pelatihan",
};

const ACTIVE_PATH = "/learning";

type SearchParams = { q?: string | string[]; category?: string | string[] };

function MaterialCard({ material }: { material: LearningMaterialSummary }) {
  return (
    <li>
      <Link
        href={`/learning/${material.id}`}
        className="block rounded-[14px] border border-line bg-white p-5 transition hover:border-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-medium text-brand-dark">
            {contentTypeLabel(material.contentType)}
          </span>
          {material.category ? (
            <span className="text-xs text-muted">{material.category}</span>
          ) : null}
        </div>
        <h2 className="mt-2 text-base font-bold text-foreground">{material.title}</h2>
        <p className="mt-1 line-clamp-3 text-sm text-muted">{material.summary}</p>
        <p className="mt-3 text-xs text-muted">
          {durationLabel(material.estimatedMinutes)}
          {material.skillTag ? ` · ${material.skillTag}` : ""}
        </p>
      </Link>
    </li>
  );
}

function CatalogueList({ catalogue }: { catalogue: LearningCatalogue }) {
  const { items, total, filters } = catalogue;
  const filtered = filters.query.length > 0 || filters.category !== null;

  if (total === 0) {
    return (
      <EmptyState
        title={filtered ? "Tidak ada materi yang cocok" : "Belum ada materi terbit"}
        description={
          filtered
            ? "Ubah kata kunci atau pilih kategori lain untuk melihat materi yang tersedia."
            : "Materi yang diterbitkan admin akan muncul di sini."
        }
      />
    );
  }

  return (
    <section className="space-y-4" aria-label="Daftar materi">
      <p className="text-sm text-muted">
        {total} materi {filtered ? "sesuai filter" : "tersedia"}
      </p>
      <ul className="grid gap-3 sm:grid-cols-2">
        {items.map((material) => (
          <MaterialCard key={material.id} material={material} />
        ))}
      </ul>
    </section>
  );
}

function LearningHistory({ entries }: { entries: LearningHistoryEntry[] }) {
  return (
    <section
      className="mb-8 rounded-2xl border border-line bg-white p-5"
      aria-labelledby="learning-history-title"
    >
      <h2 id="learning-history-title" className="text-lg font-semibold text-foreground">
        Riwayat belajar
      </h2>
      {entries.length === 0 ? (
        <p className="mt-2 text-sm text-muted">Aktivitas belajar Anda akan muncul di sini.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {entries.map((entry) => (
            <li
              key={entry.materialId}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line px-4 py-3"
            >
              <div>
                <p className="text-sm font-semibold text-foreground">{entry.title}</p>
                <p className="mt-1 text-xs text-muted">
                  Aktivitas terakhir{" "}
                  {formatLearningDate(entry.lastActivityAt) ?? "belum tersedia"}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-medium text-brand-dark">
                  {learningProgressLabel(entry.status)}
                </span>
                {entry.deletedAt ? (
                  <span className="rounded-full border border-control-border px-2.5 py-1 text-xs font-medium text-muted">
                    Materi Dihapus / Diarsipkan
                  </span>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function LearningCatalogueView({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="text-sm text-slate-500">Memuat materi pelatihan…</p>
        </div>
      }
    >
      <CatalogueContent searchParams={searchParams} />
    </Suspense>
  );
}

async function CatalogueContent({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await connection();

  const user = await getCurrentUser();
  if (!user) {
    redirect("/auth/login");
  }

  const params = await searchParams;

  let catalogue: LearningCatalogue | null = null;
  let loadError: string | null = null;
  let history: LearningHistoryEntry[] | null = null;
  let historyError: string | null = null;
  try {
    catalogue = await getPublishedMaterials(params);
  } catch (error) {
    loadError =
      error instanceof AppError
        ? error.message
        : "Materi pelatihan gagal dimuat. Coba muat ulang halaman.";
  }
  if (user.role === "jobseeker") {
    try {
      history = await getMyLearningHistory();
    } catch (error) {
      historyError =
        error instanceof AppError
          ? error.message
          : "Riwayat belajar gagal dimuat. Coba muat ulang halaman.";
    }
  }

  const filters = catalogue?.filters ?? { query: "", category: null };

  return (
    <AppShell user={user} title="Materi Pelatihan" activePath={ACTIVE_PATH}>
      <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
            <IconBookOpen className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Materi Pelatihan</h1>
            <p className="mt-1 text-sm text-muted">
              Baca artikel dan tonton video singkat untuk menyiapkan lamaran dan wawancara.
            </p>
          </div>
        </div>

        <form
          action="/learning"
          method="get"
          role="search"
          className="mb-6 rounded-[14px] border border-line bg-white p-4"
        >
          <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
            <div className="space-y-1.5">
              <label htmlFor="learning-q" className="block text-sm font-medium text-foreground">
                Cari materi
              </label>
              <input
                id="learning-q"
                name="q"
                type="search"
                defaultValue={filters.query}
                placeholder="Judul, ringkasan, atau keterampilan"
                className={inputClasses}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="learning-category"
                className="block text-sm font-medium text-foreground"
              >
                Kategori
              </label>
              <select
                id="learning-category"
                name="category"
                defaultValue={filters.category ?? ""}
                className={inputClasses}
              >
                <option value="">Semua kategori</option>
                {(catalogue?.categories ?? []).map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              className="inline-flex min-h-11 items-center justify-center rounded-[10px] bg-brand px-5 text-sm font-medium text-white transition-colors hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
            >
              Cari
            </button>
          </div>

          {filters.query.length > 0 || filters.category !== null ? (
            <p className="mt-3 text-xs">
              <Link
                href="/learning"
                className="text-brand underline underline-offset-2 hover:text-brand-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                Hapus filter
              </Link>
            </p>
          ) : null}
        </form>

        {loadError ? (
          <Alert tone="error">{loadError}</Alert>
        ) : catalogue ? (
          <>
            {historyError ? <Alert tone="error">{historyError}</Alert> : null}
            {history ? <LearningHistory entries={history} /> : null}
            <CatalogueList catalogue={catalogue} />
          </>
        ) : null}
      </main>
    </AppShell>
  );
}
