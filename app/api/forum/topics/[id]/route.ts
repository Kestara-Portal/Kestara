import { getCurrentUser } from "@/features/auth/server";
import { getForumThread } from "@/features/forum/server";
import { jsonError, jsonOk } from "@/lib/http/responses";
import { toRouteError } from "@/lib/http/route-error";

// KP-122: GET /api/forum/topics/[id]
// Satu topik beserta postingannya. Topik yang tidak ada atau tidak published
// tampil sama: 404.
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return jsonError("UNAUTHENTICATED", "Anda harus masuk terlebih dahulu.", 401);
  }

  const { id } = await context.params;

  try {
    return jsonOk(await getForumThread(id));
  } catch (error) {
    return toRouteError(error);
  }
}