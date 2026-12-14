import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/features/auth/server";
import { statusForDbError } from "@/lib/http/db-error";
import { jsonError, jsonOk, jsonValidationError } from "@/lib/http/responses";
import { portfolioInputSchema } from "@/features/profile/server";
import { zodFieldErrors } from "@/lib/validations/zod-helpers";

const PORTFOLIO_COLUMNS =
  "id, user_id, title, description, project_url, media_path, start_date, end_date, created_at, updated_at";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Update one of the authenticated user's own portfolio items.
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return jsonError("UNAUTHENTICATED", "Anda harus masuk terlebih dahulu.", 401);
  }

  const { id } = await params;
  if (!UUID.test(id)) {
    return jsonError("INVALID_ID", "ID portofolio tidak valid.", 400);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("INVALID_JSON", "Body permintaan tidak valid.", 400);
  }

  const parsed = portfolioInputSchema.safeParse(body);
  if (!parsed.success) {
    return jsonValidationError(zodFieldErrors(parsed.error));
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("portfolio_items")
    .update({
      title: parsed.data.title,
      description: parsed.data.description,
      project_url: parsed.data.projectUrl,
      start_date: parsed.data.startDate,
      end_date: parsed.data.endDate,
    })
    .eq("id", id)
    .eq("user_id", user.id)
    .select(PORTFOLIO_COLUMNS)
    .maybeSingle();

  if (error) {
    const status = statusForDbError(error.code);
    if (status === 500) {
      console.error("PATCH /api/profile/portfolio/[id] failed:", error.code);
    }
    return jsonError(
      status === 403
        ? "FORBIDDEN"
        : status === 422
          ? "INVALID_PORTFOLIO"
          : "PORTFOLIO_UPDATE_FAILED",
      status === 403
        ? "Anda tidak berwenang mengubah portofolio ini."
        : status === 422
          ? "Data portofolio tidak valid."
          : "Portofolio belum dapat diperbarui.",
      status,
    );
  }
  if (!data) {
    return jsonError(
      "PORTFOLIO_NOT_FOUND",
      "Portofolio tidak ditemukan atau bukan milik Anda.",
      404,
    );
  }

  return jsonOk({ portfolio: data });
}

// Delete one of the authenticated user's own portfolio items.
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return jsonError("UNAUTHENTICATED", "Anda harus masuk terlebih dahulu.", 401);
  }

  const { id } = await params;
  if (!UUID.test(id)) {
    return jsonError("INVALID_ID", "ID portofolio tidak valid.", 400);
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("portfolio_items")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();

  if (error) {
    const status = statusForDbError(error.code);
    if (status === 500) {
      console.error("DELETE /api/profile/portfolio/[id] failed:", error.code);
    }
    return jsonError(
      status === 403 ? "FORBIDDEN" : "PORTFOLIO_DELETE_FAILED",
      status === 403
        ? "Anda tidak berwenang menghapus portofolio ini."
        : "Portofolio belum dapat dihapus.",
      status,
    );
  }

  if (!data) {
    return jsonError(
      "PORTFOLIO_NOT_FOUND",
      "Portofolio tidak ditemukan atau bukan milik Anda.",
      404,
    );
  }

  return jsonOk({ id: data.id });
}
