import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ForumDiscussionList } from "@/features/forum";

describe("forum discussion preview", () => {
  it("renders the latest message, author, and link to the full thread", () => {
    const html = renderToStaticMarkup(
      createElement(ForumDiscussionList, {
        discussions: [
          {
            topic: {
              id: "22222222-2222-4222-8222-222222222222",
              title: "Persiapan wawancara",
              category: "Karier",
              authorName: "Pencari Kerja",
              createdAt: "2026-12-03T10:00:00Z",
            },
            latestPost: {
              body: "Bagaimana cara menjawab pertanyaan tentang pengalaman kerja?",
              authorName: "Mentor Kestara",
              createdAt: "2026-12-04T11:00:00Z",
            },
          },
        ],
      }),
    );

    expect(html).toContain("Persiapan wawancara");
    expect(html).toContain("Bagaimana cara menjawab pertanyaan tentang pengalaman kerja?");
    expect(html).toContain("Mentor Kestara");
    expect(html).toContain('href="/komunitas/22222222-2222-4222-8222-222222222222"');
  });
});
