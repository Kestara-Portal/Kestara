import { getCurrentUser } from "@/features/auth/server";
import {
  FORUM_TOPIC_MAX_PAGE_SIZE,
  FORUM_TOPIC_PAGE_SIZE,
  canWriteForum,
  createForumTopic,
  forumTopicCreateSchema,
  getForumTopics,
  parsePositiveInt,
} from "@/features/forum/server";
import { jsonError, jsonOk, jsonValidationError } from "@/lib/http/responses";
import { readJsonBody, toRouteError } from "@/lib/http/route-error";
import { zodFieldErrors } from "@/lib/validations/zod-helpers";

// KP-122: GET /api/forum/topics?page=1&limit=10
// Daftar topik forum berstatus published. Semua akun yang login boleh membaca.
// RLS di database yang menentukan baris yang terlihat.
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return jsonError("UNAUTHENTICATED", "Anda harus masuk terlebih dahulu.", 401);
  }

  const params = new URL(request.url).searchParams;
  const page = parsePositiveInt(params.get("page"), 1);
  const limit = Math.min(
    parsePositiveInt(params.get("limit"), FORUM_TOPIC_PAGE_SIZE),
    FORUM_TOPIC_MAX_PAGE_SIZE,
  );

  try {
    return jsonOk(await getForumTopics(page, limit));
  } catch (error) {
    return toRouteError(error);
  }
}

// KP-118: POST /api/forum/topics
// Membuat topik forum beserta postingan pertamanya. Penulis selalu berasal dari
// sesi. Role dicek di sini sebelum database disentuh, dan RPC mengecek lagi.
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return jsonError("UNAUTHENTICATED", "Anda harus masuk terlebih dahulu.", 401);
  }
  if (!canWriteForum(user.role)) {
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