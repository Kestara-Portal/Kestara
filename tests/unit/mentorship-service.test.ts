import { beforeEach, describe, expect, it, vi } from "vitest";

const { createClientMock } = vi.hoisted(() => ({ createClientMock: vi.fn() }));

vi.mock("@/lib/supabase/server", () => ({ createClient: createClientMock }));

import {
  createMentorshipDeps,
  getMyMentorshipSessions,
  updateMentorAvailability,
  updateMentorshipSessionByMentor,
} from "@/features/mentorship/server";
import {
  canMentorEditNotes,
  canMentorTransitionStatus,
  findMentorshipScheduleConflict,
  sortMentorshipSessions,
  type MentorshipSessionSummary,
} from "@/features/mentorship";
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
        mentor_notes: null,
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
        mentor_notes: "Bawa draf CV terbaru.",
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
        mentor_notes: null,
        created_at: "2098-12-03T00:00:00Z",
      },
    ];

    it("returns only sessions in which a Jobseeker or Mentor participates along with mentorNotes", async () => {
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
      expect(mentorSessions[1].mentorNotes).toBe("Bawa draf CV terbaru.");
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
        mentorNotes: null,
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

describe("KP-108 double booking interval overlap logic", () => {
  const existingApproved: MentorshipSessionSummary = {
    id: "existing-approved",
    jobseekerId: "jobseeker-1",
    jobseekerName: "Pencari Kerja",
    mentorId: "mentor-1",
    mentorName: "Mentor",
    sessionDate: "2027-01-15",
    startTime: "10:00:00",
    durationMinutes: 60,
    topic: "Review portofolio",
    status: "approved",
    mentorNotes: null,
    createdAt: "2026-12-10T00:00:00Z",
  };

  it.each([
    ["10:30:00", 60, true],
    ["09:30:00", 60, true],
    ["10:00:00", 60, true],
    ["09:00:00", 180, true],
    ["10:15:00", 30, true],
    ["11:00:00", 60, false],
    ["13:00:00", 60, false],
  ])(
    "evaluates overlap against 10:00-11:00 for start=%s duration=%i -> %s",
    (startTime, durationMinutes, expectedOverlap) => {
      expect(
        findMentorshipScheduleConflict(
          {
            id: "candidate-session",
            mentorId: "mentor-1",
            sessionDate: "2027-01-15",
            startTime,
            durationMinutes,
          },
          [existingApproved],
        ),
      ).toBe(expectedOverlap);
    },
  );

  it("ignores the session itself, other mentors, other dates, and non-approved sessions", () => {
    expect(
      findMentorshipScheduleConflict(
        {
          id: "existing-approved",
          mentorId: "mentor-1",
          sessionDate: "2027-01-15",
          startTime: "10:00:00",
          durationMinutes: 60,
        },
        [existingApproved],
      ),
    ).toBe(false);

    expect(
      findMentorshipScheduleConflict(
        {
          id: "other-mentor-session",
          mentorId: "mentor-2",
          sessionDate: "2027-01-15",
          startTime: "10:00:00",
          durationMinutes: 60,
        },
        [existingApproved],
      ),
    ).toBe(false);

    expect(
      findMentorshipScheduleConflict(
        {
          id: "candidate-session",
          mentorId: "mentor-1",
          sessionDate: "2027-01-15",
          startTime: "10:00:00",
          durationMinutes: 60,
        },
        [{ ...existingApproved, status: "rejected" }],
      ),
    ).toBe(false);
  });

  it("enforces allowed status transitions and note-editing states", () => {
    expect(canMentorTransitionStatus("pending", "approved")).toBe(true);
    expect(canMentorTransitionStatus("pending", "rejected")).toBe(true);
    expect(canMentorTransitionStatus("pending", "completed")).toBe(false);
    expect(canMentorTransitionStatus("approved", "completed")).toBe(true);
    expect(canMentorTransitionStatus("rejected", "approved")).toBe(false);
    expect(canMentorTransitionStatus("cancelled", "approved")).toBe(false);

    expect(canMentorEditNotes("approved")).toBe(true);
    expect(canMentorEditNotes("completed")).toBe(true);
    expect(canMentorEditNotes("pending")).toBe(false);
    expect(canMentorEditNotes("rejected")).toBe(false);
    expect(canMentorEditNotes("cancelled")).toBe(false);
  });
});

describe("KP-108 mentor schedule and session update services", () => {
  it("updates mentor availability atomically via replace_mentor_availability RPC", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: [{ day_of_week: 1, start_time: "09:00", end_time: "12:00" }],
      error: null,
    });
    createClientMock.mockResolvedValue({ rpc });

    const result = await updateMentorAvailability(
      { slots: [{ dayOfWeek: 1, startTime: "09:00", endTime: "12:00" }] },
      { id: "mentor-1", role: "mentor" },
    );

    expect(rpc).toHaveBeenCalledWith("replace_mentor_availability", {
      p_slots: [{ dayOfWeek: 1, startTime: "09:00", endTime: "12:00" }],
    });
    expect(result).toEqual({
      slots: [{ dayOfWeek: 1, startTime: "09:00", endTime: "12:00" }],
      usesDefaultAvailability: false,
    });
  });

  it("rejects availability updates from non-mentor roles", async () => {
    await expect(
      updateMentorAvailability(
        { slots: [] },
        { id: "jobseeker-1", role: "jobseeker" },
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
  });

  it("approves, rejects, and saves notes on authorized sessions", async () => {
    const rpc = vi
      .fn()
      .mockResolvedValueOnce({
        data: [
          {
            id: "session-1",
            status: "approved",
            mentor_notes: null,
            updated_at: "2026-12-14T12:00:00Z",
          },
        ],
        error: null,
      })
      .mockResolvedValueOnce({
        data: [
          {
            id: "session-1",
            status: "approved",
            mentor_notes: "Siapkan portofolio proyek.",
            updated_at: "2026-12-14T12:05:00Z",
          },
        ],
        error: null,
      });
    createClientMock.mockResolvedValue({ rpc });

    const approved = await updateMentorshipSessionByMentor(
      "session-1",
      { status: "approved" },
      { id: "mentor-1", role: "mentor" },
    );
    expect(approved.status).toBe("approved");

    const noted = await updateMentorshipSessionByMentor(
      "session-1",
      { mentorNotes: "Siapkan portofolio proyek." },
      { id: "mentor-1", role: "mentor" },
    );
    expect(noted.mentorNotes).toBe("Siapkan portofolio proyek.");
  });

  it("maps database double-booking conflict and prevents concurrent double approval", async () => {
    let callCount = 0;
    const rpc = vi.fn().mockImplementation(async () => {
      callCount += 1;
      if (callCount === 1) {
        return {
          data: [
            {
              id: "session-a",
              status: "approved",
              mentor_notes: null,
              updated_at: "2026-12-14T12:00:00Z",
            },
          ],
          error: null,
        };
      }
      return {
        data: null,
        error: { code: "P0001", message: "MENTORSHIP_SCHEDULE_CONFLICT" },
      };
    });
    createClientMock.mockResolvedValue({ rpc });

    const [first, second] = await Promise.allSettled([
      updateMentorshipSessionByMentor(
        "session-a",
        { status: "approved" },
        { id: "mentor-1", role: "mentor" },
      ),
      updateMentorshipSessionByMentor(
        "session-b",
        { status: "approved" },
        { id: "mentor-1", role: "mentor" },
      ),
    ]);

    expect(first.status).toBe("fulfilled");
    expect(second.status).toBe("rejected");
    if (second.status === "rejected") {
      expect(second.reason).toMatchObject({
        code: "MENTORSHIP_SCHEDULE_CONFLICT",
        status: 409,
      });
    }
  });

  it("rejects notes on rejected/pending sessions and blocks non-mentor or cross-mentor updates", async () => {
    await expect(
      updateMentorshipSessionByMentor(
        "session-1",
        { status: "rejected", mentorNotes: "Catatan tidak boleh" },
        { id: "mentor-1", role: "mentor" },
      ),
    ).rejects.toMatchObject({ code: "MENTORSHIP_NOTES_NOT_ALLOWED", status: 400 });

    await expect(
      updateMentorshipSessionByMentor(
        "session-1",
        { status: "approved" },
        { id: "jobseeker-1", role: "jobseeker" },
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });

    const rpc = vi.fn().mockResolvedValue({
      data: null,
      error: { code: "42501", message: "MENTORSHIP_FORBIDDEN" },
    });
    createClientMock.mockResolvedValue({ rpc });

    await expect(
      updateMentorshipSessionByMentor(
        "other-mentor-session",
        { status: "approved" },
        { id: "mentor-1", role: "mentor" },
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
  });
});
