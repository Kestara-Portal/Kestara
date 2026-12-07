import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined, push: () => undefined }),
}));

import { ForumPostCard, type ForumPostView } from "@/features/forum";

/**
 * KP-124 / KP-128: tombol Edit hanya muncul untuk postingan milik pembaca, dan
 * label "diedit" hanya muncul setelah database mencatat edited_at.
 */

const base: ForumPostView = {
  id: "44444444-4444-4444-8444-444444444444",
  parentPostId: null,
  body: "Isi postingan milik penulis topik.",
  authorName: "Jobseeker A",
  isAuthor: false,
  editedAt: null,
  createdAt: "2026-12-03T10:00:00Z",
};

function render(post: ForumPostView): string {
  return renderToStaticMarkup(createElement(ForumPostCard, { post }));
}

describe("ForumPostCard", () => {
  it("shows no Edit control on someone else's post", () => {
    const html = render(base);

    expect(html).not.toContain(">Edit<");
    expect(html).toContain("Isi postingan milik penulis topik.");
  });

  it("shows Edit on the reader's own post", () => {
    const html = render({ ...base, isAuthor: true });

    expect(html).toContain(">Edit<");
  });

  it("does not claim a post was edited before it was", () => {
    const html = render({ ...base, isAuthor: true });

    expect(html.toLowerCase()).not.toContain("diedit");
  });

  it("marks an edited post with the stored timestamp", () => {
    const html = render({ ...base, isAuthor: true, editedAt: "2026-12-05T04:00:00Z" });

    expect(html).toContain("(diedit");
    expect(html).toContain("2026");
  });

  it("keeps the edit form out of the initial render", () => {
    const html = render({ ...base, isAuthor: true });

    expect(html).not.toContain("<textarea");
    expect(html).not.toContain(">Simpan<");
  });
});
