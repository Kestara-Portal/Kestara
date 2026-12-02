import { getCurrentUser } from "@/features/auth/server";
import { createForumTopic, forumTopicCreateSchema } from "@/features/forum/server";
import { jsonError, jsonOk, jsonValidationError } from "@/lib/http/responses";
import { readJsonBody, toRouteError } from "@/lib/http/route-error";
import { zodFieldErrors } from "@/lib/validations/zod-helpers";

// KP-118: POST /api/forum/topics
// Membuat topik forum beserta postingan pertamanya. Penulis selalu berasal dari
// sesi. Role dicek di sini sebelum database disentuh, dan RPC mengecek lagi.
const FORUM_WRITER_ROLES: readonly string[] = ["jobseeker", "mentor", "recruiter"];

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return jsonError("UNAUTHENTICATED", "Anda harus masuk terlebih dahulu.", 401);
  }
  if (!FORUM_WRITER_ROLES.includes(user.role)) {
    return jsonError(
      "FORBIDDEN",
      "Hanya pencari kerja, mentor, atau rekruter yang dapat membuat topik diskusi.",
      403,
    );
  }

  const body = await readJsonBody(request);
  if (body === null) {
    return jsonError("INVALID_JSON", "Body permintaan tidak valid.", 400);
  }

  const parsed = forumTopicCreateSchema.safeParse(body);
  if (!parsed.success) {
    return jsonValidationError(zodFieldErrors(parsed.error));
  }

  try {
    const topicId = await createForumTopic(parsed.data);
    return jsonOk({ topicId }, { status: 201 });
  } catch (error) {
    return toRouteError(error);
  }
}