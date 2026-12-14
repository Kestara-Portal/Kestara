import { getCurrentUser } from "@/features/auth/server";
import {
  FORUM_DISCUSSION_PREVIEW_DEFAULT_LIMIT,
  FORUM_DISCUSSION_PREVIEW_MAX_LIMIT,
  getRecentForumDiscussions,
  parsePositiveInt,
} from "@/features/forum/server";
import { jsonError, jsonOk } from "@/lib/http/responses";
import { toRouteError } from "@/lib/http/route-error";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return jsonError("UNAUTHENTICATED", "Anda harus masuk terlebih dahulu.", 401);
  }

  const params = new URL(request.url).searchParams;
  const limit = Math.min(
    parsePositiveInt(params.get("limit"), FORUM_DISCUSSION_PREVIEW_DEFAULT_LIMIT),
    FORUM_DISCUSSION_PREVIEW_MAX_LIMIT,
  );

  try {
    return jsonOk(await getRecentForumDiscussions(limit));
  } catch (error) {
    return toRouteError(error);
  }
}
