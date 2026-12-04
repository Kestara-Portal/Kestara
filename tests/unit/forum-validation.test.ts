import { describe, expect, it } from "vitest";

import { forumTopicCreateSchema } from "@/features/forum/server";

const base = {
  title: "Tips wawancara pertama",
  category: "Karier",
  body: "Ada yang punya pengalaman wawancara pertama di perusahaan teknologi?",
};

describe("forumTopicCreateSchema", () => {
  it("accepts a valid payload", () => {
    expect(forumTopicCreateSchema.safeParse(base).success).toBe(true);
  });

  it("trims the title and body", () => {
    const result = forumTopicCreateSchema.safeParse({
      ...base,
      title: "  Tips wawancara  ",
      body: "   Isi topik yang cukup panjang.   ",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.title).toBe("Tips wawancara");
      expect(result.data.body).toBe("Isi topik yang cukup panjang.");
    }
  });

  it("rejects a too-short title", () => {
    expect(forumTopicCreateSchema.safeParse({ ...base, title: "AB" }).success).toBe(false);
  });

  it("rejects a title longer than 150 characters", () => {
    expect(
      forumTopicCreateSchema.safeParse({ ...base, title: "a".repeat(151) }).success,
    ).toBe(false);
  });

  it("rejects an empty or too-short body", () => {
    expect(forumTopicCreateSchema.safeParse({ ...base, body: "" }).success).toBe(false);
    expect(forumTopicCreateSchema.safeParse({ ...base, body: "Pendek" }).success).toBe(false);
  });

  it("rejects a body longer than 5000 characters", () => {
    expect(
      forumTopicCreateSchema.safeParse({ ...base, body: "a".repeat(5001) }).success,
    ).toBe(false);
  });

  it("normalizes a missing, null, or blank category to null", () => {
    for (const category of [undefined, null, "", "   "]) {
      const result = forumTopicCreateSchema.safeParse({ ...base, category });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.category).toBeNull();
      }
    }
  });

  it("rejects a category longer than 60 characters", () => {
    expect(
      forumTopicCreateSchema.safeParse({ ...base, category: "a".repeat(61) }).success,
    ).toBe(false);
  });
});