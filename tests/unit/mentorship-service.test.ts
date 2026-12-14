import { describe, expect, it, vi } from "vitest";

import { createMentorshipDeps } from "@/features/mentorship/server";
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
