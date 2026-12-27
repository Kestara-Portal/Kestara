import { AuthError, requireRole } from "@/features/auth/server";
import {
  getMentorAvailability,
  mentorAvailabilityUpdateSchema,
  updateMentorAvailability,
} from "@/features/mentorship/server";
import { jsonError, jsonOk } from "@/lib/http/responses";
import { toRouteError } from "@/lib/http/route-error";
import { zodFieldErrors } from "@/lib/validations/zod-helpers";

export async function GET() {
  try {
    const actor = await requireRole(["mentor"]);
    const schedule = await getMentorAvailability(actor);
    return jsonOk(schedule);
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

async function handleUpdateAvailability(request: Request) {
  try {
    const actor = await requireRole(["mentor"]);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return jsonError("INVALID_JSON", "Body permintaan tidak valid.", 400);
    }

    const parsed = mentorAvailabilityUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        "VALIDATION_ERROR",
        "Periksa kembali slot ketersediaan jadwal yang Anda masukkan.",
        400,
        zodFieldErrors(parsed.error),
      );
    }

    const schedule = await updateMentorAvailability(parsed.data, actor);
    return jsonOk(schedule);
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

export async function PUT(request: Request) {
  return handleUpdateAvailability(request);
}

export async function PATCH(request: Request) {
  return handleUpdateAvailability(request);
}
