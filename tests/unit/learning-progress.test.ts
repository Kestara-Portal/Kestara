import { beforeEach, describe, expect, it, vi } from "vitest";

const { createClientMock } = vi.hoisted(() => ({ createClientMock: vi.fn() }));

vi.mock("@/lib/supabase/server", () => ({ createClient: createClientMock }));

import { saveLearningProgress } from "@/features/learning/service";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const MATERIAL_ID = "22222222-2222-4222-8222-222222222222";

function readClient(data: unknown) {
  const query: Record<string, unknown> = {};
  query.eq = vi.fn(() => query);
  query.maybeSingle = vi.fn().mockResolvedValue({ data, error: null });
  return {
    from: vi.fn(() => ({
      select: vi.fn(() => query),
    })),
    query,
  };
}

function writeClient(data: unknown) {
  const single = vi.fn().mockResolvedValue({ data, error: null });
  const select = vi.fn(() => ({ single }));
  const upsert = vi.fn(() => ({ select }));
  return {
    from: vi.fn(() => ({ upsert })),
    upsert,
  };
}

beforeEach(() => {
  createClientMock.mockReset();
});

describe("saveLearningProgress", () => {
  it("does not downgrade a completed learner when the material is reopened", async () => {
    const completed = {
      id: "progress-1",
      user_id: USER_ID,
      training_material_id: MATERIAL_ID,
      status: "completed",
      started_at: "2026-12-10T10:00:00.000Z",
      completed_at: "2026-12-10T10:15:00.000Z",
      last_activity_at: "2026-12-10T10:15:00.000Z",
      created_at: "2026-12-10T10:00:00.000Z",
      updated_at: "2026-12-10T10:15:00.000Z",
    };
    const read = readClient(completed);
    createClientMock.mockResolvedValue(read);

    const result = await saveLearningProgress(USER_ID, MATERIAL_ID, "in_progress", true);

    expect(result).toEqual(completed);
    expect(createClientMock).toHaveBeenCalledTimes(1);
  });

  it("creates an in-progress record from a learner's first activity", async () => {
    const read = readClient(null);
    const write = writeClient({
      id: "progress-2",
      user_id: USER_ID,
      training_material_id: MATERIAL_ID,
      status: "in_progress",
    });
    createClientMock.mockResolvedValueOnce(read).mockResolvedValueOnce(write);

    await saveLearningProgress(USER_ID, MATERIAL_ID, "in_progress", true);

    expect(write.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: USER_ID,
        training_material_id: MATERIAL_ID,
        status: "in_progress",
        started_at: expect.any(String),
        completed_at: null,
        last_activity_at: expect.any(String),
      }),
      { onConflict: "user_id,training_material_id" },
    );
  });

  it("preserves the start time when a learner completes the material", async () => {
    const existing = {
      id: "progress-3",
      user_id: USER_ID,
      training_material_id: MATERIAL_ID,
      status: "in_progress",
      started_at: "2026-12-10T10:00:00.000Z",
      completed_at: null,
      last_activity_at: "2026-12-10T10:00:00.000Z",
      created_at: "2026-12-10T10:00:00.000Z",
      updated_at: "2026-12-10T10:00:00.000Z",
    };
    const read = readClient(existing);
    const write = writeClient({
      ...existing,
      status: "completed",
      completed_at: "2026-12-10T10:15:00.000Z",
    });
    createClientMock.mockResolvedValueOnce(read).mockResolvedValueOnce(write);

    await saveLearningProgress(USER_ID, MATERIAL_ID, "completed", true);

    expect(write.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "completed",
        started_at: existing.started_at,
        completed_at: expect.any(String),
      }),
      { onConflict: "user_id,training_material_id" },
    );
  });
});
