import { createClient } from "@/lib/supabase/server";
import { hasSupabaseEnv } from "@/lib/supabase/config";
import { AppError } from "@/lib/utils/errors";

/**
 * Public vacancy list (KP-39/KP-41).
 *
 * Reads published rows from `public.jobs`; RLS limits the result to vacancies
 * the caller may see. Nothing here is generated: a missing company or location
 * is returned as null and rendered as "not provided" by the UI.
 */

export type PublicVacancy = {
  id: string;
  title: string;
  companyName: string | null;
  location: string | null;
  employmentType: string | null;
  /** Publication date, falling back to the creation date for legacy rows. */
  postedAt: string | null;
};

export type VacancyPage = {
  data: PublicVacancy[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export const VACANCY_DEFAULT_PAGE_SIZE = 6;
export const VACANCY_MAX_PAGE_SIZE = 50;

export async function getPublishedVacancies(
  page: number,
  limit: number,
): Promise<VacancyPage> {
  if (!hasSupabaseEnv()) {
    throw new AppError(
      "Daftar lowongan belum tersedia karena koneksi database belum dikonfigurasi.",
      "VACANCIES_UNAVAILABLE",
      503,
    );
  }

  const supabase = await createClient();

  const safeLimit = Math.min(Math.max(1, limit), VACANCY_MAX_PAGE_SIZE);
  const requestedPage = Math.max(1, page);
  const from = (requestedPage - 1) * safeLimit;

  const { data, error, count } = await supabase
    .from("jobs")
    .select(
      "id, title, location, employment_type, published_at, created_at, companies ( name )",
      { count: "exact" },
    )
    .eq("status", "published")
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .range(from, from + safeLimit - 1);

  if (error) {
    console.error("getPublishedVacancies failed:", error.code);
    throw new AppError("Daftar lowongan gagal dimuat.", "VACANCIES_LOAD_FAILED", 500);
  }

  const total = count ?? (data?.length ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const safePage = Math.min(requestedPage, totalPages);

  // A page past the end is re-read so the caller never gets an empty page while
  // `total` says rows exist.
  if (safePage !== requestedPage && total > 0) {
    return getPublishedVacancies(safePage, safeLimit);
  }

  const vacancies: PublicVacancy[] = (data ?? []).map((row) => {
    const company = Array.isArray(row.companies) ? row.companies[0] : row.companies;

    return {
      id: row.id,
      title: row.title,
      companyName: company?.name ?? null,
      location: row.location ?? null,
      employmentType: row.employment_type ?? null,
      postedAt: row.published_at ?? row.created_at ?? null,
    };
  });

  return {
    data: vacancies,
    page: safePage,
    limit: safeLimit,
    total,
    totalPages,
  };
}
