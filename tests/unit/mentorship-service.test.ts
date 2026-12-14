import { beforeEach, describe, expect, it, vi } from "vitest";

const { createClientMock } = vi.hoisted(() => ({ createClientMock: vi.fn() }));

vi.mock("@/lib/supabase/server", () => ({ createClient: createClientMock }));

import {
  createMentorshipDeps,
  getMyMentorshipSessions,
} from "@/features/mentorship/server";
import { sortMentorshipSessions } from "@/features/mentorship";
import { AppError } from "@/lib/utils/errors";

const request = {
  mentorId: "550e8400-e29b-41d4-a716-446655440000",
  date: "2027-01-15",
  time: "09:00",
  topic: "Persiapan wawancara kerja",
};

function createDeps(result: { data: unknown; error: { code?: string; message: string } | null }) {
  const rpc = vi.fn(async () => result);
  const client = { rpc } as unknown as Parameters<typeof createMentorshipDeps>[0];
  return { deps: createMentorshipDeps(client), rpc };
}

beforeEach(() => {
  createClientMock.mockReset();
});

describe("mentorship request service adapter", () => {
  it("rejects a slot outside mentor availability with a clear client error", async () => {
    const { deps } = createDeps({
      data: null,
      error: { code: "P0001", message: "MENTORSHIP_OUTSIDE_AVAILABILITY" },
    });

    await expect(deps.requestSession(request)).rejects.toMatchObject({
      code: "MENTORSHIP_OUTSIDE_AVAILABILITY",
      status: 400,
    });
  });

  describe("participant mentorship session reads", () => {
    const rows = [
      {
        id: "jobseeker-session",
        jobseeker_id: "jobseeker-1",
        jobseeker_name: "Pencari Kerja",
        mentor_id: "mentor-1",
        mentor_name: "Mentor",
        session_date: "2099-01-10",
        start_time: "09:00:00",
        duration_minutes: 60,
        topic: "Persiapan karir",
        status: "pending",
        created_at: "2098-12-01T00:00:00Z",
      },
      {
        id: "mentor-session",
        jobseeker_id: "jobseeker-2",
        jobseeker_name: "Pencari Kerja Lain",
        mentor_id: "mentor-1",
        mentor_name: "Mentor",
        session_date: "2099-01-11",
        start_time: "10:00:00",
        duration_minutes: 60,
        topic: "Persiapan karir",
        status: "approved",
        created_at: "2098-12-02T00:00:00Z",
      },
      {
        id: "unrelated-session",
        jobseeker_id: "jobseeker-3",
        jobseeker_name: "Pengguna Lain",
        mentor_id: "mentor-2",
        mentor_name: "Mentor Lain",
        session_date: "2099-01-12",
        start_time: "11:00:00",
        duration_minutes: 60,
        topic: "Persiapan karir",
        status: "pending",
        created_at: "2098-12-03T00:00:00Z",
      },
    ];

    it("returns only sessions in which a Jobseeker or Mentor participates", async () => {
      const rpc = vi.fn().mockResolvedValue({ data: rows, error: null });
      createClientMock.mockResolvedValue({ rpc });

      const jobseekerSessions = await getMyMentorshipSessions({
        id: "jobseeker-1",
        role: "jobseeker",
      });
      const mentorSessions = await getMyMentorshipSessions({
        id: "mentor-1",
        role: "mentor",
      });

      expect(jobseekerSessions.map((session) => session.id)).toEqual(["jobseeker-session"]);
      expect(mentorSessions.map((session) => session.id)).toEqual([
        "jobseeker-session",
        "mentor-session",
      ]);
      expect(rpc).toHaveBeenCalledWith("get_my_mentorship_sessions");
    });

    it("orders the nearest upcoming sessions first, then past sessions newest-first", () => {
      const makeSession = (id: string, sessionDate: string, startTime: string) => ({
        id,
        jobseekerId: "jobseeker-1",
        jobseekerName: "Pencari Kerja",
        mentorId: "mentor-1",
        mentorName: "Mentor",
        sessionDate,
        startTime,
        durationMinutes: 60,
        topic: "Persiapan karir",
        status: "pending" as const,
        createdAt: "2026-12-01T00:00:00Z",
      });

      const ordered = sortMentorshipSessions(
        [
          makeSession("past-yesterday", "2026-12-13", "09:00:00"),
          makeSession("upcoming-tomorrow", "2026-12-15", "09:00:00"),
          makeSession("past-today", "2026-12-14", "11:00:00"),
          makeSession("upcoming-today", "2026-12-14", "13:00:00"),
        ],
        new Date("2026-12-14T05:00:00Z"),
      );

      expect(ordered.map((session) => session.id)).toEqual([
        "upcoming-today",
        "upcoming-tomorrow",
        "past-today",
        "past-yesterday",
      ]);
    });
  });

  it("rejects a slot already occupied by an active session with conflict status", async () => {
    const { deps } = createDeps({
      data: null,
      error: { code: "P0001", message: "MENTORSHIP_SLOT_TAKEN" },
    });

    await expect(deps.requestSession(request)).rejects.toMatchObject({
      code: "MENTORSHIP_SLOT_TAKEN",
      status: 409,
    });
  });

  it("returns the created session identifier after the database accepts the request", async () => {
    const { deps, rpc } = createDeps({
      data: "550e8400-e29b-41d4-a716-446655440001",
      error: null,
    });

    await expect(deps.requestSession(request)).resolves.toEqual({
      id: "550e8400-e29b-41d4-a716-446655440001",
    });
    expect(rpc).toHaveBeenCalledWith("create_mentorship_session", {
      p_mentor_id: request.mentorId,
      p_session_date: request.date,
      p_start_time: request.time,
      p_topic: request.topic,
    });
  });

  it("does not turn unexpected database failures into successful requests", async () => {
    const { deps } = createDeps({
      data: null,
      error: { code: "XX000", message: "database detail" },
    });

    await expect(deps.requestSession(request)).rejects.toBeInstanceOf(AppError);
    await expect(deps.requestSession(request)).rejects.toMatchObject({
      code: "MENTORSHIP_CREATE_FAILED",
      status: 500,
    });
  });
});
