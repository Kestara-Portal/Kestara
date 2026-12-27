import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { inputClasses } from "@/components/ui/form-field";
import { IconClipboardCheck } from "@/components/ui/icons";
import { AppShell, getCurrentUser } from "@/features/auth/server";
import { AppError } from "@/lib/utils/errors";

import {
  assessmentDurationLabel,
  type CandidateAssessmentCatalogue,
  type CandidateAssessmentSummaryDTO,
} from "../dto";
import { listPublishedAssessmentsForCandidate } from "../read-service";

export const metadata: Metadata = {
  title: "Asesmen Kompetensi",
};

const ACTIVE_PATH = "/assessments";

type SearchParams = { q?: string | string[]; category?: string | string[] };

function AssessmentCard({ assessment }: { assessment: CandidateAssessmentSummaryDTO }) {
  return (
    <li>
      <Link
        href={`/assessments/${assessment.id}`}
        className="flex h-full flex-col justify-between rounded-[14px] border border-line bg-white p-5 transition hover:border-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-medium text-brand-dark">
              {assessment.category}
            </span>
            {assessment.skillTag ? (
              <span className="rounded-full border border-line px-2.5 py-1 text-xs text-muted">
                {assessment.skillTag}
              </span>
            ) : null}
          </div>
          <h2 className="mt-2.5 text-base font-bold text-foreground">{assessment.title}</h2>
          <p className="mt-1 line-clamp-3 text-sm text-muted">{assessment.description}</p>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-muted tabular-nums">
          <span>
            {assessment.questionCount} soal · {assessmentDurationLabel(assessment.durationMinutes)}
          </span>
          <span className="font-semibold text-brand">Baca & Kerjakan</span>
        </div>
      </Link>
    </li>
  );
}

function CatalogueList({ catalogue }: { catalogue: CandidateAssessmentCatalogue }) {
  const { items, total, filters } = catalogue;
  const filtered = filters.query.length > 0 || filters.category !== null;

  if (total === 0) {
    return (
      <EmptyState
        title={filtered ? "Tidak ada asesmen yang cocok" : "Belum ada tes kompetensi terbit"}
        description={
          filtered
            ? "Ubah kata kunci pencarian atau pilih kategori lain untuk melihat daftar tes kompetensi."
            : "Tes kompetensi standar yang sudah diterbitkan admin akan tampil di sini."
        }
      />
    );
  }

  return (
    <section className="space-y-4" aria-label="Daftar asesmen kompetensi">
      <p className="text-sm text-muted tabular-nums">
        {total} tes kompetensi {filtered ? "sesuai filter" : "tersedia"}
      </p>
      <ul className="grid gap-3 sm:grid-cols-2">
        {items.map((assessment) => (
          <AssessmentCard key={assessment.id} assessment={assessment} />
        ))}
      </ul>
    </section>
  );
}

export default function AssessmentCatalogueView({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="text-sm text-slate-500">Memuat daftar asesmen kompetensi...</p>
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
  if (user.role !== "jobseeker") {
    redirect("/dashboard");
  }

  const params = await searchParams;

  let catalogue: CandidateAssessmentCatalogue | null = null;
  let loadError: string | null = null;
  try {
    catalogue = await listPublishedAssessmentsForCandidate(params);
  } catch (error) {
    loadError =
      error instanceof AppError
        ? error.message
        : "Daftar asesmen kompetensi gagal dimuat. Coba muat ulang halaman.";
  }

  const filters = catalogue?.filters ?? { query: "", category: null };

  return (
    <AppShell user={user} title="Asesmen Kompetensi" activePath={ACTIVE_PATH}>
      <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
            <IconClipboardCheck className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Asesmen Kompetensi
            </h1>
            <p className="mt-1 text-sm text-muted">
              Pilih kategori tes keterampilan untuk membaca instruksi dan soal yang diujikan.
            </p>
          </div>
        </div>

        <form
          action="/assessments"
          method="get"
          role="search"
          className="mb-6 rounded-[14px] border border-line bg-white p-4"
        >
          <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
            <div className="space-y-1.5">
              <label htmlFor="assessment-q" className="block text-sm font-medium text-foreground">
                Cari asesmen
              </label>
              <input
                id="assessment-q"
                name="q"
                type="search"
                defaultValue={filters.query}
                placeholder="Judul tes, kategori, atau keahlian"
                className={inputClasses}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="assessment-category"
                className="block text-sm font-medium text-foreground"
              >
                Kategori
              </label>
              <select
                id="assessment-category"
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
                href="/assessments"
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
          <CatalogueList catalogue={catalogue} />
        ) : null}
      </main>
    </AppShell>
  );
}
