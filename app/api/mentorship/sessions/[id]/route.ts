import { z } from "zod";

import { AuthError, requireRole } from "@/features/auth/server";
import {
  mentorshipSessionUpdateSchema,
  updateMentorshipSessionByMentor,
} from "@/features/mentorship/server";
import { jsonError, jsonOk } from "@/lib/http/responses";
import { toRouteError } from "@/lib/http/route-error";
import { zodFieldErrors } from "@/lib/validations/zod-helpers";

const sessionIdSchema = z.uuid({ error: "ID sesi mentorship tidak valid." });

type RouteContext = {
  params: Promise<{ id: string }>;
};

async function handleUpdateSession(request: Request, context: RouteContext) {
  try {
    const actor = await requireRole(["mentor"]);

    const { id } = await context.params;
    const parsedId = sessionIdSchema.safeParse(id);
    if (!parsedId.success) {
      return jsonError("INVALID_SESSION_ID", "ID sesi mentorship tidak valid.", 400);
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return jsonError("INVALID_JSON", "Body permintaan tidak valid.", 400);
    }

    const parsed = mentorshipSessionUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        "VALIDATION_ERROR",
        "Periksa kembali status atau catatan bimbingan yang dikirim.",
        400,
        zodFieldErrors(parsed.error),
      );
    }

    const session = await updateMentorshipSessionByMentor(
      parsedId.data,
      parsed.data,
      actor,
    );
    return jsonOk({ session });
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

export async function PATCH(request: Request, context: RouteContext) {
  return handleUpdateSession(request, context);
}

export async function PUT(request: Request, context: RouteContext) {
  return handleUpdateSession(request, context);
}
