import Link from "next/link";
import { connection } from "next/server";

import { SectionLabel } from "@/components/ui/section-label";
import { formatDate } from "@/features/dashboard";
import { AppError } from "@/lib/utils/errors";
import { getPublishedVacancies, type PublicVacancy } from "../public-list";

const PREVIEW_LIMIT = 4;

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

export type PreviewResult =
  | { kind: "ok"; vacancies: PublicVacancy[] }
  | { kind: "error"; message: string };

/**
 * Reads the newest published vacancies through the same public query the
 * `/lowongan` page uses. A failure is reported as an outage, never replaced
 * with sample rows.
 */
async function loadPreview(): Promise<PreviewResult> {
  try {
    const page = await getPublishedVacancies(1, PREVIEW_LIMIT);
    return { kind: "ok", vacancies: page.data };
  } catch (error) {
    return {
      kind: "error",
      message:
        error instanceof AppError
          ? error.message
          : "Lowongan terbaru belum dapat dimuat karena gangguan pada server.",
    };
  }
}

function VacancyCard({ vacancy }: { vacancy: PublicVacancy }) {
  const postedAt = formatDate(vacancy.postedAt);

  return (
    <Link
      href={`/jobs/${vacancy.id}`}
      className={`group flex h-full flex-col rounded-[14px] border border-line bg-white p-5 transition-colors hover:border-brand ${focusRing}`}
    >
      <h3 className="text-base font-semibold text-foreground transition-colors group-hover:text-brand">
        {vacancy.title}
      </h3>
      <p className="mt-1 text-sm text-muted">
        {vacancy.companyName ?? "Perusahaan tidak dicantumkan"}
      </p>

      <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-4 text-xs text-muted">
        {vacancy.location ? <span>{vacancy.location}</span> : null}
        {vacancy.employmentType ? (
          <span className="rounded-full bg-brand-soft px-2 py-0.5 font-medium text-brand-dark">
            {vacancy.employmentType}
          </span>
        ) : null}
        {postedAt ? <span>Terbit {postedAt}</span> : null}
      </div>
    </Link>
  );
}

export async function VacancyPreview() {
  await connection();
  const result = await loadPreview();
  return <VacancyPreviewView result={result} />;
}

/**
 * Presentational half of the section. Exported so the populated, empty and
 * error states can be rendered from fixtures in a unit test.
 */
export function VacancyPreviewView({ result }: { result: PreviewResult }) {
  return (
    <section
      aria-labelledby="lowongan-terbaru"
      className="border-t border-line bg-white py-14 sm:py-16"
    >
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <SectionLabel index="01" label="Lowongan terbaru" />
            <h2
              id="lowongan-terbaru"
              className="mt-3 text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              Lowongan yang sudah dibuka
            </h2>
          </div>
          <Link
            href="/lowongan"
            className={`inline-flex min-h-11 items-center rounded-[10px] text-sm font-semibold text-brand underline decoration-brand/40 underline-offset-4 transition-colors hover:text-brand-dark hover:decoration-brand ${focusRing}`}
          >
            Lihat semua lowongan
          </Link>
        </div>

        <div className="mt-8">
          {result.kind === "error" ? (
            <div role="alert" className="rounded-[14px] border border-danger bg-white p-6">
              <p className="text-sm font-semibold text-foreground">
                Lowongan terbaru belum dapat dimuat
              </p>
              <p className="mt-1 text-sm text-muted">{result.message}</p>
              <p className="mt-3 text-sm text-muted">
                Daftar lengkap masih bisa dibuka di{" "}
                <Link
                  href="/lowongan"
                  className={`font-semibold text-brand underline decoration-brand/40 underline-offset-4 hover:text-brand-dark hover:decoration-brand ${focusRing}`}
                >
                  halaman lowongan
                </Link>
                .
              </p>
            </div>
          ) : result.vacancies.length === 0 ? (
            <div className="mx-auto max-w-xl rounded-[14px] border border-dashed border-control-border bg-white px-6 py-10 text-center">
              <p className="text-sm font-semibold text-foreground">
                Belum ada lowongan yang dipublikasikan
              </p>
              <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-muted">
                Lowongan akan tampil di sini setelah perusahaan menerbitkannya.
              </p>
            </div>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2">
              {result.vacancies.map((vacancy) => (
                <li key={vacancy.id} className="flex">
                  <VacancyCard vacancy={vacancy} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

/** Reserves the section height while the query runs, so the page below holds still. */
export function VacancyPreviewFallback() {
  return (
    <section className="border-t border-line bg-white py-14 sm:py-16">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <SectionLabel index="01" label="Lowongan terbaru" />
            <h2 className="mt-3 text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Lowongan yang sudah dibuka
            </h2>
          </div>
          <span className="min-h-11 w-40" aria-hidden="true" />
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2" aria-busy="true" aria-live="polite">
          <p className="sr-only">Memuat lowongan terbaru.</p>
          {[0, 1, 2, 3].map((index) => (
            <div
              key={index}
              className="h-[7.5rem] rounded-[14px] border border-line bg-brand-soft/40 motion-safe:animate-pulse"
            />
          ))}
        </div>
      </div>
    </section>
  );
}
