import { AuthError, getCurrentUser, requireRole } from "@/features/auth/server";
import { mentorshipRequestSchema } from "@/features/mentorship/server";
import {
  getMyMentorshipSessions,
  requestMentorshipSession,
} from "@/features/mentorship/server";
import { jsonError, jsonOk } from "@/lib/http/responses";
import { toRouteError } from "@/lib/http/route-error";
import { zodFieldErrors } from "@/lib/validations/zod-helpers";

export async function GET() {
  const actor = await getCurrentUser();
  if (!actor) {
    return jsonError("UNAUTHENTICATED", "Anda harus masuk terlebih dahulu.", 401);
  }

  try {
    const sessions = await getMyMentorshipSessions(actor);
    return jsonOk({ sessions });
  } catch (error) {
    return toRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireRole(["jobseeker"]);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return jsonError("INVALID_JSON", "Body permintaan tidak valid.", 400);
    }

    const parsed = mentorshipRequestSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        "VALIDATION_ERROR",
        "Lengkapi pilihan mentor, tanggal, jam, dan topik bimbingan.",
        400,
        zodFieldErrors(parsed.error),
      );
    }

    const session = await requestMentorshipSession(parsed.data, actor);
    return jsonOk({ ...session, status: "pending" }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return jsonError(
        error.code,
        error.message,
        error.code === "UNAUTHENTICATED" ? 401 : 403,
      );
    }
    return toRouteError(error);
  }
}
