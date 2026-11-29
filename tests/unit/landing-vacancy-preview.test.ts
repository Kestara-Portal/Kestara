import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { VacancyPreviewView } from "@/features/vacancies/server";

/**
 * The public database currently holds no published vacancies, so the populated
 * branch is exercised here with fixtures. These rows are test inputs, not
 * product claims, and they never reach the running page.
 */

const fixtures = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    title: "Backend Engineer",
    companyName: "Nusantara Digital",
    location: "Jakarta",
    employmentType: "full_time",
    postedAt: "2026-11-27T03:00:00.000Z",
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    title: "Data Analyst",
    companyName: null,
    location: null,
    employmentType: null,
    postedAt: null,
  },
];

describe("landing vacancy preview", () => {
  it("links every card to its vacancy detail", () => {
    const html = renderToStaticMarkup(
      createElement(VacancyPreviewView, { result: { kind: "ok", vacancies: fixtures } }),
    );

    for (const vacancy of fixtures) {
      expect(html).toContain(`href="/jobs/${vacancy.id}"`);
    }
  });

  it("renders the vacancy fields and honest fallbacks for missing values", () => {
    const html = renderToStaticMarkup(
      createElement(VacancyPreviewView, { result: { kind: "ok", vacancies: fixtures } }),
    );

    expect(html).toContain("Backend Engineer");
    expect(html).toContain("Nusantara Digital");
    expect(html).toContain("Jakarta");
    // A missing company, location, type or date is never invented.
    expect(html).toContain("Perusahaan tidak dicantumkan");
    expect(html).not.toContain("Terbit 1 Jan");
  });

  it("shows an empty state instead of sample rows when nothing is published", () => {
    const html = renderToStaticMarkup(
      createElement(VacancyPreviewView, { result: { kind: "ok", vacancies: [] } }),
    );

    expect(html).toContain("Belum ada lowongan yang dipublikasikan");
    expect(html).not.toContain("/jobs/");
  });

  it("reports a load failure as an alert", () => {
    const html = renderToStaticMarkup(
      createElement(VacancyPreviewView, {
        result: { kind: "error", message: "Daftar lowongan gagal dimuat." },
      }),
    );

    expect(html).toContain('role="alert"');
    expect(html).toContain("Lowongan terbaru belum dapat dimuat");
    expect(html).toContain("Daftar lowongan gagal dimuat.");
  });
});
