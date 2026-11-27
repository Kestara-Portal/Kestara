import { NextResponse } from "next/server";

import { AppError } from "@/lib/utils/errors";
import {
  getPublishedVacancies,
  VACANCY_DEFAULT_PAGE_SIZE,
  VACANCY_MAX_PAGE_SIZE,
} from "@/lib/vacancies/public-list";

// GET /api/lowongan?page=1&limit=6 -> daftar lowongan aktif (KP-41)
// Reads published vacancies from the database; there is no sample dataset.
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const page = Number.parseInt(params.get("page") ?? "1", 10);
  const limit = Number.parseInt(
    params.get("limit") ?? String(VACANCY_DEFAULT_PAGE_SIZE),
    10,
  );

  const safePage = Number.isInteger(page) && page > 0 ? page : 1;
  const safeLimit =
    Number.isInteger(limit) && limit > 0
      ? Math.min(limit, VACANCY_MAX_PAGE_SIZE)
      : VACANCY_DEFAULT_PAGE_SIZE;

  try {
    return NextResponse.json(await getPublishedVacancies(safePage, safeLimit));
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json(
        { error: { code: error.code, message: error.message } },
        { status: error.status },
      );
    }

    console.error(
      "GET /api/lowongan gagal:",
      error instanceof Error ? error.message : "unknown",
    );
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Daftar lowongan gagal dimuat." } },
      { status: 500 },
    );
  }
}
