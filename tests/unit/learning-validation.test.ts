import { describe, expect, it } from "vitest";

import {
  contentTypeLabel,
  durationLabel,
  isAllowedMediaUrl,
  isLearningId,
  learningSearchPattern,
  normaliseLearningFilters,
  toSafeEmbedUrl,
} from "@/features/learning/dto";
import {
  adminLearningProgressSchema,
  trainingMaterialSchema,
  trainingMaterialUpdateSchema,
  userLearningProgressSchema,
  validateLearningId,
} from "@/features/learning/validations";

/**
 * KP-84: aturan validasi materi pelatihan. Batas panjang di sini adalah batas
 * yang juga dipakai CHECK di tabel public.training_materials.
 */

const validArticle = {
  title: "Menyusun CV yang mudah dipindai",
  summary: "Panduan singkat menyiapkan CV untuk seleksi awal.",
  contentType: "article",
  contentBody: "Mulai dari ringkasan satu paragraf, lalu daftar pengalaman yang relevan.",
  mediaUrl: "",
  category: "Karier",
  skillTag: "CV",
  estimatedMinutes: "10",
  isPublished: false,
};

const MATERIAL_ID = "22222222-2222-4222-8222-222222222222";

describe("trainingMaterialSchema", () => {
  it("accepts a complete article and normalises empty optionals to null", () => {
    const parsed = trainingMaterialSchema.safeParse(validArticle);

    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.contentType).toBe("article");
    expect(parsed.data.estimatedMinutes).toBe(10);
    expect(parsed.data.mediaUrl).toBeNull();
    expect(parsed.data.category).toBe("Karier");
  });

  it("rejects a title below the minimum length", () => {
    const parsed = trainingMaterialSchema.safeParse({ ...validArticle, title: "ab" });

    expect(parsed.success).toBe(false);
    if (parsed.success) return;
    expect(parsed.error.issues[0]?.path).toEqual(["title"]);
    expect(parsed.error.issues[0]?.message).toContain("minimal 3 karakter");
  });

  it("rejects a summary below the minimum length", () => {
    const parsed = trainingMaterialSchema.safeParse({ ...validArticle, summary: "Singkat" });

    expect(parsed.success).toBe(false);
    if (parsed.success) return;
    expect(parsed.error.issues[0]?.path).toEqual(["summary"]);
  });

  it("requires content_body for an article", () => {
    const parsed = trainingMaterialSchema.safeParse({ ...validArticle, contentBody: "" });

    expect(parsed.success).toBe(false);
    if (parsed.success) return;
    expect(parsed.error.issues.some((issue) => issue.path[0] === "contentBody")).toBe(true);
  });

  it("requires media_url for a video and accepts it without body text", () => {
    const missing = trainingMaterialSchema.safeParse({
      ...validArticle,
      contentType: "video",
      contentBody: "",
      mediaUrl: "",
    });
    expect(missing.success).toBe(false);
    if (!missing.success) {
      const issue = missing.error.issues.find((entry) => entry.path[0] === "mediaUrl");
      expect(issue?.message).toBe("Materi video wajib punya tautan media.");
    }

    const complete = trainingMaterialSchema.safeParse({
      ...validArticle,
      contentType: "video",
      contentBody: "",
      mediaUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    });
    expect(complete.success).toBe(true);
  });

  it("accepts public http and https links but rejects unsafe or non-public URLs", () => {
    for (const mediaUrl of [
      "javascript:alert(1)",
      "https://localhost/video",
      "https://127.0.0.1/video",
    ]) {
      const parsed = trainingMaterialSchema.safeParse({ ...validArticle, mediaUrl });
      expect(parsed.success, mediaUrl).toBe(false);
    }
  });

  it("rejects an unknown content type", () => {
    const parsed = trainingMaterialSchema.safeParse({ ...validArticle, contentType: "podcast" });
    expect(parsed.success).toBe(false);
  });

  it("keeps duration as an optional whole number of minutes within range", () => {
    for (const invalid of ["0", "601", "abc", "1.5"]) {
      expect(
        trainingMaterialSchema.safeParse({ ...validArticle, estimatedMinutes: invalid }).success,
        invalid,
      ).toBe(false);
    }

    const empty = trainingMaterialSchema.safeParse({ ...validArticle, estimatedMinutes: "" });
    expect(empty.success).toBe(true);
    if (empty.success) expect(empty.data.estimatedMinutes).toBeNull();

    const boundary = trainingMaterialSchema.safeParse({ ...validArticle, estimatedMinutes: "600" });
    expect(boundary.success).toBe(true);
    if (boundary.success) expect(boundary.data.estimatedMinutes).toBe(600);
  });

  it("refuses a non-boolean publication flag", () => {
    const parsed = trainingMaterialSchema.safeParse({ ...validArticle, isPublished: "ya" });
    expect(parsed.success).toBe(false);
  });
});

describe("media helpers", () => {
  it("allows only http(s) URLs with a public host", () => {
    expect(isAllowedMediaUrl("https://example.com/video")).toBe(true);
    expect(isAllowedMediaUrl("http://example.com/video")).toBe(true);
    expect(isAllowedMediaUrl("https://localhost/video")).toBe(false);
    expect(isAllowedMediaUrl("javascript:alert(1)")).toBe(false);
    expect(isAllowedMediaUrl("bukan tautan")).toBe(false);
  });

  it("builds embed URLs only for known video hosts", () => {
    expect(toSafeEmbedUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    );
    expect(toSafeEmbedUrl("https://youtu.be/dQw4w9WgXcQ")).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    );
    expect(toSafeEmbedUrl("https://vimeo.com/76979871")).toBe(
      "https://player.vimeo.com/video/76979871",
    );
    expect(toSafeEmbedUrl("https://example.com/video")).toBeNull();
    expect(toSafeEmbedUrl("http://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(toSafeEmbedUrl(null)).toBeNull();
  });
});

describe("KP-92 edit and progress validation", () => {
  const validEdit = {
    ...validArticle,
    mediaUrl: "https://example.com/materi",
  };

  it("rejects empty or malformed required edit fields with Indonesian messages", () => {
    for (const payload of [
      { ...validEdit, contentBody: "   " },
      { ...validEdit, mediaUrl: "   " },
      { ...validEdit, mediaUrl: "ftp://example.com/materi" },
    ]) {
      const parsed = trainingMaterialUpdateSchema.safeParse(payload);
      expect(parsed.success).toBe(false);
      if (parsed.success) continue;
      expect(parsed.error.issues.some((issue) => issue.path[0] === "contentBody" || issue.path[0] === "mediaUrl")).toBe(true);
    }
  });

  it("accepts complete edit content and all supported progress states", () => {
    expect(trainingMaterialUpdateSchema.safeParse(validEdit).success).toBe(true);
    expect(adminLearningProgressSchema.safeParse({
      userId: "11111111-1111-4111-8111-111111111111",
      status: "completed",
    }).success).toBe(true);
    expect(userLearningProgressSchema.safeParse({ status: "in_progress" }).success).toBe(true);
  });

  it("rejects unrecognized states and prevents a learner from setting not started", () => {
    expect(adminLearningProgressSchema.safeParse({
      userId: "11111111-1111-4111-8111-111111111111",
      status: "passed",
    }).success).toBe(false);
    expect(userLearningProgressSchema.safeParse({ status: "not_started" }).success).toBe(false);
  });
});

describe("learning presentation helpers", () => {
  it("labels content types", () => {
    expect(contentTypeLabel("article")).toBe("Artikel");
    expect(contentTypeLabel("video")).toBe("Video");
    expect(contentTypeLabel("module")).toBe("Modul");
  });

  it("does not invent a duration when none is set", () => {
    expect(durationLabel(15)).toBe("± 15 menit");
    expect(durationLabel(null)).toBe("Durasi belum dicantumkan");
  });

  it("validates material identifiers", () => {
    expect(isLearningId(MATERIAL_ID)).toBe(true);
    expect(isLearningId("bukan-uuid")).toBe(false);
    expect(validateLearningId(MATERIAL_ID)).toBeNull();
    expect(validateLearningId("bukan-uuid")).toBe("Format ID materi tidak valid.");
  });

  it("trims and caps the catalogue filters", () => {
    expect(normaliseLearningFilters({ q: "  cv   wawancara  ", category: " Karier " })).toEqual({
      query: "cv wawancara",
      category: "Karier",
    });
    expect(normaliseLearningFilters({ q: "   ", category: "  " })).toEqual({
      query: "",
      category: null,
    });

    const long = normaliseLearningFilters({ q: "a".repeat(200) });
    expect(long.query).toHaveLength(80);
  });

  it("sanitises the search term before it becomes a PostgREST filter", () => {
    expect(learningSearchPattern("cv,status.eq.published")).toBe("%cv status.eq.published%");
    expect(learningSearchPattern("(a)*b%c\\")).toBe("%a b c%");
  });
});
