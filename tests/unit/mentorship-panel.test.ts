import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/forum", () => ({
  ForumDiscussionPanel: () => createElement("div", null, "Forum preview"),
}));

import {
  MentorshipSessionsPanel,
  type MentorshipSessionSummary,
} from "@/features/mentorship";

const baseSession: MentorshipSessionSummary = {
  id: "550e8400-e29b-41d4-a716-446655440010",
  jobseekerId: "jobseeker-1",
  jobseekerName: "Siti Rahma",
  mentorId: "mentor-1",
  mentorName: "Budi Santoso",
  sessionDate: "2027-01-15",
  startTime: "10:00:00",
  durationMinutes: 60,
  topic: "Review portofolio frontend",
  status: "pending",
  mentorNotes: null,
  createdAt: "2026-12-14T10:00:00Z",
};

describe("MentorshipSessionsPanel (KP-108)", () => {
  it("renders mentor availability editor, approval actions, and notes form for mentor", () => {
    const html = renderToStaticMarkup(
      createElement(MentorshipSessionsPanel, {
        viewerRole: "mentor",
        initialAvailability: { slots: [], usesDefaultAvailability: true },
        sessions: [
          baseSession,
          {
            ...baseSession,
            id: "session-approved",
            status: "approved",
            mentorNotes: "Fokus pada studi kasus proyek.",
          },
          {
            ...baseSession,
            id: "session-rejected",
            status: "rejected",
            mentorNotes: null,
          },
        ],
      }),
    );

    expect(html).toContain("Ketersediaan jadwal mingguan");
    expect(html).toContain("Simpan ketersediaan");
    expect(html).toContain("Terima");
    expect(html).toContain("Tolak");
    expect(html).toContain("Catatan hasil bimbingan");
    expect(html).toContain("Fokus pada studi kasus proyek.");
    expect(html).toContain("Tandai selesai");
  });

  it("renders approval status and mentor notes for the participating jobseeker without mentor controls", () => {
    const html = renderToStaticMarkup(
      createElement(MentorshipSessionsPanel, {
        viewerRole: "jobseeker",
        sessions: [
          {
            ...baseSession,
            status: "approved",
            mentorNotes: "Silakan unggah draf CV sebelum pertemuan.",
          },
        ],
      }),
    );

    expect(html).toContain("Disetujui");
    expect(html).toContain("Catatan hasil bimbingan");
    expect(html).toContain("Silakan unggah draf CV sebelum pertemuan.");
    expect(html).toContain("Muat ulang jadwal");
    expect(html).not.toContain("Ketersediaan jadwal mingguan");
    expect(html).not.toContain("Tandai selesai");
  });
});
