import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireUserMock, createClientMock, revalidatePathMock } = vi.hoisted(() => ({
  requireUserMock: vi.fn(),
  createClientMock: vi.fn(),
  revalidatePathMock: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: revalidatePathMock }));
vi.mock("@/lib/supabase/server", () => ({ createClient: createClientMock }));
vi.mock("@/features/auth/server", () => {
  class MockAuthError extends Error {
    readonly code: string;

    constructor(message: string, code: string) {
      super(message);
      this.name = "AuthError";
      this.code = code;
    }
  }

  return { requireUser: requireUserMock, AuthError: MockAuthError };
});

import { AuthError } from "@/features/auth/server";
import { formatForumEditedLabel } from "@/features/forum/format";
import { updateForumPostAction } from "@/features/forum/server";
import { forumPostEditSchema } from "@/features/forum";

/**
 * KP-124 / KP-128: hanya penulis postingan yang boleh mengubah isinya, dan
 * penolakan terjadi sebelum database disentuh.
 */

const AUTHOR_ID = "11111111-1111-4111-8111-111111111111";
const POST_ID = "44444444-4444-4444-8444-444444444444";
const VALID_BODY = "Isi postingan yang sudah diperbaiki dan cukup panjang.";

type Result = { data: unknown; error: { code?: string } | null };

function client(result: Result) {
  const maybeSingle = vi.fn().mockResolvedValue(result);
  const select = vi.fn(() => ({ maybeSingle }));
  const authorFilter = vi.fn(() => ({ select }));
  const idFilter = vi.fn(() => ({ eq: authorFilter }));
  const update = vi.fn(() => ({ eq: idFilter }));
  return { from: vi.fn(() => ({ update })), update, idFilter, authorFilter };
}

beforeEach(() => {
  requireUserMock.mockReset();
  createClientMock.mockReset();
  revalidatePathMock.mockReset();
});

describe("forumPostEditSchema", () => {
  it("trims the body and rejects an empty or too short edit", () => {
    const parsed = forumPostEditSchema.safeParse({ body: `  ${VALID_BODY}  ` });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.body).toBe(VALID_BODY);

    const short = forumPostEditSchema.safeParse({ body: "terlalu" });
    expect(short.success).toBe(false);
    if (!short.success) {
      expect(short.error.issues[0]?.path).toEqual(["body"]);
      expect(short.error.issues[0]?.message).toContain("minimal 10 karakter");
    }
  });

  it("rejects an over long body and a non-string body", () => {
    expect(forumPostEditSchema.safeParse({ body: "a".repeat(5001) }).success).toBe(false);
    expect(forumPostEditSchema.safeParse({ body: 42 }).success).toBe(false);
  });
});

describe("formatForumEditedLabel", () => {
  it("stays silent until the post has been edited", () => {
    expect(formatForumEditedLabel(null)).toBeNull();
  });

  it("labels an edited post with the database timestamp", () => {
    const label = formatForumEditedLabel("2026-12-04T09:00:00Z");
    expect(label?.startsWith("diedit ")).toBe(true);
    expect(label).toContain("2026");
  });
});

describe("updateForumPostAction", () => {
  it("rejects an unauthenticated caller before any database access", async () => {
    requireUserMock.mockRejectedValue(
      new AuthError("Anda harus masuk terlebih dahulu.", "UNAUTHENTICATED"),
    );

    const result = await updateForumPostAction(POST_ID, { body: VALID_BODY });

    expect(result.ok).toBe(false);
    expect(result.message).toContain("masuk");
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it("rejects an admin, who moderates instead of writing", async () => {
    requireUserMock.mockResolvedValue({ id: AUTHOR_ID, role: "admin" });

    const result = await updateForumPostAction(POST_ID, { body: VALID_BODY });

    expect(result.ok).toBe(false);
    expect(result.message).toBe("Hanya penulis diskusi yang dapat mengubah postingan.");
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it("returns field errors without writing when the body is invalid", async () => {
    requireUserMock.mockResolvedValue({ id: AUTHOR_ID, role: "jobseeker" });

    const result = await updateForumPostAction(POST_ID, { body: "pendek" });

    expect(result.ok).toBe(false);
    expect(result.fieldErrors.body).toBeTruthy();
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it("updates only the caller's own post and returns the stored values", async () => {
    requireUserMock.mockResolvedValue({ id: AUTHOR_ID, role: "jobseeker" });
    const supabase = client({
      data: { id: POST_ID, body: VALID_BODY, edited_at: "2026-12-05T04:00:00Z" },
      error: null,
    });
    createClientMock.mockResolvedValue(supabase);

    const result = await updateForumPostAction(POST_ID, { body: `  ${VALID_BODY}  ` });

    expect(result.ok).toBe(true);
    expect(result.body).toBe(VALID_BODY);
    expect(result.editedAt).toBe("2026-12-05T04:00:00Z");
    expect(supabase.update).toHaveBeenCalledWith({ body: VALID_BODY });
    expect(supabase.idFilter).toHaveBeenCalledWith("id", POST_ID);
    expect(supabase.authorFilter).toHaveBeenCalledWith("author_id", AUTHOR_ID);
    expect(revalidatePathMock).toHaveBeenCalledWith("/komunitas");
  });

  it("answers with a not-found message when the post belongs to someone else", async () => {
    requireUserMock.mockResolvedValue({ id: AUTHOR_ID, role: "mentor" });
    createClientMock.mockResolvedValue(client({ data: null, error: null }));

    const result = await updateForumPostAction(POST_ID, { body: VALID_BODY });

    expect(result.ok).toBe(false);
    expect(result.message).toBe("Postingan tidak ditemukan atau bukan milik Anda.");
  });

  it("reports a database ownership rejection as a refusal, not a success", async () => {
    requireUserMock.mockResolvedValue({ id: AUTHOR_ID, role: "recruiter" });
    createClientMock.mockResolvedValue(client({ data: null, error: { code: "42501" } }));

    const result = await updateForumPostAction(POST_ID, { body: VALID_BODY });

    expect(result.ok).toBe(false);
    expect(result.message).toContain("hanya dapat mengubah postingan milik Anda");
  });
});
