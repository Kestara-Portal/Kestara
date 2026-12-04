import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { LearningMaterialContent, type LearningMaterialDetail } from "@/features/learning";

/**
 * KP-88: isi materi dirender dari teks biasa, video hanya disematkan untuk host
 * yang dikenal, dan tidak ada angka progres atau durasi yang dikarang.
 */

const base: LearningMaterialDetail = {
  id: "22222222-2222-4222-8222-222222222222",
  title: "Menyusun CV yang mudah dipindai",
  summary: "Panduan singkat menyiapkan CV untuk seleksi awal.",
  contentType: "article",
  category: "Karier",
  skillTag: "CV",
  estimatedMinutes: null,
  isPublished: true,
  createdAt: "2026-12-05T03:00:00Z",
  updatedAt: "2026-12-05T03:00:00Z",
  contentBody: null,
  mediaUrl: null,
};

function render(material: LearningMaterialDetail): string {
  return renderToStaticMarkup(createElement(LearningMaterialContent, { material }));
}

describe("LearningMaterialContent", () => {
  it("renders each paragraph of an article as text", () => {
    const html = render({
      ...base,
      contentBody: "Paragraf pertama tentang ringkasan.\n\nParagraf kedua tentang pengalaman.",
    });

    expect(html).toContain("Paragraf pertama tentang ringkasan.");
    expect(html).toContain("Paragraf kedua tentang pengalaman.");
    expect(html.match(/<p/g)?.length ?? 0).toBeGreaterThanOrEqual(3);
  });

  it("never renders body text as HTML", () => {
    const html = render({
      ...base,
      contentBody: "<script>alert(1)</script> dan teks biasa yang cukup panjang.",
    });

    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("embeds a known video host in an iframe with a title", () => {
    const html = render({
      ...base,
      contentType: "video",
      contentBody: null,
      mediaUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    });

    expect(html).toContain("<iframe");
    expect(html).toContain("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(html).toContain("Video: Menyusun CV yang mudah dipindai");
    expect(html).not.toContain("<script>");
  });

  it("links out instead of embedding an unknown video host", () => {
    const html = render({
      ...base,
      contentType: "video",
      contentBody: null,
      mediaUrl: "https://example.com/rekaman-wawancara",
    });

    expect(html).not.toContain("<iframe");
    expect(html).toContain('href="https://example.com/rekaman-wawancara"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("Buka video di tab baru");
  });

  it("states that a duration was not provided instead of inventing one", () => {
    const html = render({ ...base, contentBody: "Isi materi yang cukup panjang untuk uji." });

    expect(html).toContain("Durasi belum dicantumkan");
  });

  it("shows the stated duration when the admin provided one", () => {
    const html = render({
      ...base,
      contentBody: "Isi materi yang cukup panjang untuk uji.",
      estimatedMinutes: 7,
    });

    expect(html).toContain("± 7 menit");
  });

  it("keeps progress out of the material view", () => {
    const html = render({ ...base, contentBody: "Isi materi yang cukup panjang untuk uji." });

    expect(html.toLowerCase()).not.toContain("progres");
    expect(html).not.toContain("%");
    expect(html.toLowerCase()).not.toContain("selesai");
  });
});
