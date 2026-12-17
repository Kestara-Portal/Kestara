import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AdminOverviewView } from "@/features/dashboard";
import { JobseekerOverviewView } from "@/features/dashboard";
import { RecruiterOverviewView } from "@/features/dashboard";
import { MentorshipSessionsPanel } from "@/features/mentorship";

/**
 * Renders each role view with fixture data, so the populated markup is
 * exercised without a seeded database. The numbers in the fixtures are test
 * inputs, not product claims.
 */

const jobseekerOverview = {
  counts: { total: 3, inReview: 2, progressed: 1, closed: 0 },
  recentApplications: [
    {
      id: "app-1",
      jobId: "job-1",
      jobTitle: "Backend Engineer",
      companyName: "Nusantara Digital",
      status: "shortlisted" as const,
      appliedAt: "2026-11-28T03:00:00.000Z",
    },
  ],
  completeness: { completed: 2, total: 7, missing: ["Bio singkat", "Minimal satu portofolio"] },
  latestVacancies: [
    {
      id: "job-2",
      title: "Data Analyst",
      companyName: "Sagara Data",
      location: "Jakarta",
      type: "full_time",
      createdAt: "2026-11-27T03:00:00.000Z",
    },
  ],
};

const recruiterOverview = {
  companies: [{ id: "c-1", name: "Nusantara Digital" }],
  publishedJobs: 2,
  totalApplicants: 5,
  awaitingReview: 3,
  vacancies: [
    {
      id: "job-1",
      title: "Backend Engineer",
      status: "published" as const,
      applicantCount: 4,
      awaitingReviewCount: 2,
    },
    {
      id: "job-2",
      title: "Data Analyst",
      status: "draft" as const,
      applicantCount: 1,
      awaitingReviewCount: 1,
    },
  ],
};

const adminOverview = {
  totalUsers: 12,
  totalCompanies: 4,
  pendingVerifications: 2,
  publishedJobs: 7,
};

describe("role dashboard views", () => {
  it("renders the jobseeker overview with status labels and links", () => {
    const html = renderToStaticMarkup(
      createElement(JobseekerOverviewView, {
        firstName: "Budi",
        overview: jobseekerOverview,
        mentorshipSessions: [],
      }),
    );

    expect(html).toContain("Ringkasan lamaran");
    expect(html).toContain("Halo Budi");
    expect(html).toContain("Backend Engineer");
    expect(html).toContain("Masuk Shortlist");
    expect(html).toContain('href="/jobs/job-1"');
    expect(html).toContain("Profil terisi 2 dari 7 bagian");
    expect(html).toContain("Lengkapi profil");
    expect(html).toContain("Diskusi terbaru");
  });

  it("renders mentorship schedule and forum discussion sections for a Mentor", () => {
    const html = renderToStaticMarkup(
      createElement(MentorshipSessionsPanel, {
        sessions: [],
        viewerRole: "mentor",
      }),
    );

    expect(html).toContain("Permintaan mentorship");
    expect(html).toContain("Diskusi terbaru");
    expect(html).toContain("Buka komunitas");
  });

  it("renders the recruiter overview with applicant counts and screening links", () => {
    const html = renderToStaticMarkup(
      createElement(RecruiterOverviewView, { overview: recruiterOverview }),
    );

    expect(html).toContain("Ringkasan rekrutmen");
    expect(html).toContain("Nusantara Digital");
    expect(html).toContain('href="/recruiter/applicants/job-1"');
    expect(html).toContain("4 pelamar");
    expect(html).toContain("2 menunggu ditinjau");
    expect(html).toContain('href="/jobs/new"');
  });

  it("renders the admin overview with both console links", () => {
    const html = renderToStaticMarkup(
      createElement(AdminOverviewView, { overview: adminOverview }),
    );

    expect(html).toContain("Ringkasan platform");
    expect(html).toContain('href="/admin/companies"');
    expect(html).toContain('href="/admin/users"');
    expect(html).toContain("12");
  });

  it("shows the empty states instead of zero-filled lists", () => {
    const html = renderToStaticMarkup(
      createElement(JobseekerOverviewView, {
        firstName: "Budi",
        mentorshipSessions: [],
        overview: {
          ...jobseekerOverview,
          recentApplications: [],
          latestVacancies: [],
          counts: { total: 0, inReview: 0, progressed: 0, closed: 0 },
        },
      }),
    );

    expect(html).toContain("Belum ada lamaran");
    expect(html).toContain("Belum ada lowongan terbit");
  });

  it("asks a recruiter without a company to register one", () => {
    const html = renderToStaticMarkup(
      createElement(RecruiterOverviewView, {
        overview: {
          companies: [],
          publishedJobs: 0,
          totalApplicants: 0,
          awaitingReview: 0,
          vacancies: [],
        },
      }),
    );

    expect(html).toContain("Belum terhubung ke perusahaan");
    expect(html).toContain('href="/dashboard/company/register"');
  });
});
