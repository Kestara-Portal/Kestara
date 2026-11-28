import { describe, expect, it } from "vitest";

import {
  applicationStatusTone,
  buildProfileCompleteness,
  formatDate,
  summarizeApplications,
  summarizeVacancies,
} from "@/lib/services/dashboard-summary";
import type { ApplicationStatus } from "@/types/database";

describe("summarizeApplications", () => {
  it("puts every status in exactly one bucket", () => {
    const statuses: ApplicationStatus[] = [
      "submitted",
      "under_review",
      "screening",
      "shortlisted",
      "interview",
      "assessment",
      "accepted",
      "rejected",
      "withdrawn",
      "cancelled",
    ];

    const counts = summarizeApplications(statuses);

    expect(counts).toEqual({ total: 10, inReview: 4, progressed: 3, closed: 3 });
    expect(counts.inReview + counts.progressed + counts.closed).toBe(counts.total);
  });

  it("returns zeros when the candidate has no applications", () => {
    expect(summarizeApplications([])).toEqual({
      total: 0,
      inReview: 0,
      progressed: 0,
      closed: 0,
    });
  });
});

describe("buildProfileCompleteness", () => {
  it("names the parts that are still empty", () => {
    const completeness = buildProfileCompleteness({
      bio: "   ",
      phoneNumber: null,
      educationLevel: null,
      yearsOfExperience: null,
      experienceSummary: null,
      skillCount: 2,
      portfolioCount: 0,
    });

    expect(completeness.completed).toBe(1);
    expect(completeness.total).toBe(7);
    expect(completeness.missing).toEqual([
      "Bio singkat",
      "Nomor telepon",
      "Jenjang pendidikan",
      "Lama pengalaman kerja",
      "Ringkasan pengalaman",
      "Minimal satu portofolio",
    ]);
  });

  it("reports a complete profile with nothing missing", () => {
    const completeness = buildProfileCompleteness({
      bio: "Backend engineer",
      phoneNumber: "08123456789",
      educationLevel: "S1 Teknik Informatika",
      yearsOfExperience: 3,
      experienceSummary: "Empat tahun membangun API pembayaran.",
      skillCount: 1,
      portfolioCount: 1,
    });

    expect(completeness.completed).toBe(7);
    expect(completeness.missing).toEqual([]);
  });

  it("counts zero years of experience as filled, not empty", () => {
    const completeness = buildProfileCompleteness({
      bio: null,
      phoneNumber: null,
      educationLevel: null,
      yearsOfExperience: 0,
      experienceSummary: null,
      skillCount: 0,
      portfolioCount: 0,
    });

    expect(completeness.completed).toBe(1);
    expect(completeness.missing).not.toContain("Lama pengalaman kerja");
  });
});

describe("summarizeVacancies", () => {
  it("counts applicants per vacancy and keeps vacancies with none", () => {
    const summaries = summarizeVacancies(
      [
        { id: "a", title: "Backend Engineer", status: "published" },
        { id: "b", title: "Data Analyst", status: "draft" },
      ],
      [
        { job_id: "a", status: "submitted" },
        { job_id: "a", status: "under_review" },
        { job_id: "a", status: "accepted" },
        { job_id: "unknown", status: "submitted" },
      ],
    );

    expect(summaries).toEqual([
      {
        id: "a",
        title: "Backend Engineer",
        status: "published",
        applicantCount: 3,
        awaitingReviewCount: 2,
      },
      {
        id: "b",
        title: "Data Analyst",
        status: "draft",
        applicantCount: 0,
        awaitingReviewCount: 0,
      },
    ]);
  });
});

describe("applicationStatusTone", () => {
  it("separates progress, positive and neutral states", () => {
    expect(applicationStatusTone("under_review")).toBe("progress");
    expect(applicationStatusTone("shortlisted")).toBe("progress");
    expect(applicationStatusTone("interview")).toBe("positive");
    expect(applicationStatusTone("accepted")).toBe("positive");
    expect(applicationStatusTone("rejected")).toBe("neutral");
    expect(applicationStatusTone("withdrawn")).toBe("neutral");
  });
});

describe("formatDate", () => {
  it("renders a stable Indonesian date in the display timezone", () => {
    expect(formatDate("2026-11-28T03:00:00.000Z")).toBe("28 Nov 2026");
  });

  it("returns null for empty or invalid input", () => {
    expect(formatDate(null)).toBeNull();
    expect(formatDate("bukan tanggal")).toBeNull();
  });
});
