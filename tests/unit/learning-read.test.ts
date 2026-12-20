import { beforeEach, describe, expect, it, vi } from "vitest";

const { createClientMock } = vi.hoisted(() => ({ createClientMock: vi.fn() }));

vi.mock("@/lib/supabase/server", () => ({ createClient: createClientMock }));

import {
  getMyLearningHistory,
  getPublishedMaterial,
  getPublishedMaterials,
} from "@/features/learning/read-service";
import { AppError } from "@/lib/utils/errors";

/**
 * KP-88: pembacaan katalog hanya mengambil materi terbit, dan filter pengguna
 * tidak dapat membentuk klausa PostgREST lain.
 */

const MATERIAL_ID = "22222222-2222-4222-8222-222222222222";

type QueryResult = { data: unknown; error: { code?: string } | null };

type Call = { method: string; args: unknown[] };

function client(results: QueryResult[]) {
  const queue = [...results];
  const calls: Call[] = [];

  function make() {
    const query: Record<string, unknown> = {};
    for (const method of ["select", "eq", "is", "or", "not", "order"]) {
      query[method] = (...args: unknown[]) => {
        calls.push({ method, args });
        return query;
      };
    }
    query.maybeSingle = () => Promise.resolve(queue.shift() ?? { data: null, error: null });
    query.then = (onFulfilled: unknown, onRejected: unknown) =>
      Promise.resolve(queue.shift() ?? { data: [], error: null }).then(
        onFulfilled as (value: unknown) => unknown,
        onRejected as (reason: unknown) => unknown,
      );
    return query;
  }

  return {
    calls,
    from: (table: string) => {
      calls.push({ method: "from", args: [table] });
      return make();
    },
  };
}

function historyClient(data: unknown, error: { code?: string } | null = null) {
  const rpc = vi.fn().mockResolvedValue({ data, error });
  return { rpc };
}

const articleRow = {
  id: MATERIAL_ID,
  title: "Menyusun CV yang mudah dipindai",
  summary: "Panduan singkat menyiapkan CV untuk seleksi awal.",
  content_type: "article",
  content_body: "Mulai dari ringkasan satu paragraf.",
  media_url: null,
  category: "Karier",
  skill_tag: "CV",
  estimated_minutes: 10,
  is_published: true,
  created_by: "11111111-1111-4111-8111-111111111111",
  created_at: "2026-12-05T03:00:00Z",
  updated_at: "2026-12-05T03:00:00Z",
};

beforeEach(() => {
  createClientMock.mockReset();
});

describe("getPublishedMaterials", () => {
  it("asks the database for published rows only", async () => {
    const supabase = client([
      { data: [articleRow], error: null },
      { data: [{ category: "Karier" }], error: null },
    ]);
    createClientMock.mockResolvedValue(supabase);

    const catalogue = await getPublishedMaterials({});

    expect(supabase.calls).toContainEqual({ method: "eq", args: ["is_published", true] });
    expect(supabase.calls).toContainEqual({ method: "is", args: ["deleted_at", null] });
    expect(supabase.calls.filter((call) => call.method === "is")).toHaveLength(2);
    expect(catalogue.total).toBe(1);
    expect(catalogue.items[0]).toMatchObject({
      id: MATERIAL_ID,
      title: articleRow.title,
      contentType: "article",
      estimatedMinutes: 10,
    });
    expect(catalogue.filters).toEqual({ query: "", category: null });
  });

  it("applies the category and sanitised search filters", async () => {
    const supabase = client([
      { data: [], error: null },
      { data: [], error: null },
    ]);
    createClientMock.mockResolvedValue(supabase);

    await getPublishedMaterials({ q: "cv,status.eq.published", category: "Karier" });

    expect(supabase.calls).toContainEqual({ method: "eq", args: ["category", "Karier"] });
    const orCall = supabase.calls.find((call) => call.method === "or");
    expect(orCall?.args[0]).toContain("%cv status.eq.published%");
  });

  it("lists each published category once, sorted", async () => {
    const supabase = client([
      { data: [], error: null },
      {
        data: [{ category: "Wawancara" }, { category: "Karier" }, { category: "Karier" }],
        error: null,
      },
    ]);
    createClientMock.mockResolvedValue(supabase);

    const catalogue = await getPublishedMaterials({});

    expect(catalogue.categories).toEqual(["Karier", "Wawancara"]);
  });

  it("reports a load failure instead of returning an empty catalogue", async () => {
    const supabase = client([{ data: null, error: { code: "42501" } }]);
    createClientMock.mockResolvedValue(supabase);

    await expect(getPublishedMaterials({})).rejects.toMatchObject({
      status: 500,
      code: "TRAINING_MATERIAL_LOAD_FAILED",
    });
  });

  describe("getMyLearningHistory", () => {
    it("reads only the caller's progress and retains a soft-deleted title", async () => {
      const rpc = historyClient([
        {
          training_material_id: MATERIAL_ID,
          title: "Materi yang diarsipkan",
          status: "completed",
          last_activity_at: "2026-12-10T10:15:00Z",
          completed_at: "2026-12-10T10:15:00Z",
          deleted_at: "2026-12-12T10:15:00Z",
        },
      ]);
      createClientMock.mockResolvedValue(rpc);

      await expect(getMyLearningHistory()).resolves.toEqual([
        {
          materialId: MATERIAL_ID,
          title: "Materi yang diarsipkan",
          status: "completed",
          lastActivityAt: "2026-12-10T10:15:00Z",
          completedAt: "2026-12-10T10:15:00Z",
          deletedAt: "2026-12-12T10:15:00Z",
        },
      ]);
      expect(rpc.rpc).toHaveBeenCalledWith("get_my_learning_history");
    });
  });
});

describe("getPublishedMaterial", () => {
  it("rejects a malformed identifier without a query", async () => {
    await expect(getPublishedMaterial("bukan-uuid")).rejects.toBeInstanceOf(AppError);
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it("returns the detail of a published material", async () => {
    const supabase = client([{ data: articleRow, error: null }]);
    createClientMock.mockResolvedValue(supabase);

    const material = await getPublishedMaterial(MATERIAL_ID);

    expect(supabase.calls).toContainEqual({ method: "eq", args: ["is_published", true] });
    expect(material.contentBody).toBe(articleRow.content_body);
    expect(material.mediaUrl).toBeNull();
  });

  it("answers 404 for a draft or missing row", async () => {
    createClientMock.mockResolvedValue(client([{ data: null, error: null }]));

    await expect(getPublishedMaterial(MATERIAL_ID)).rejects.toMatchObject({
      status: 404,
      code: "NOT_FOUND",
    });
  });
});
