import {
  updateAssessmentCertificateStatus,
  updateCertificateStatusSchema,
  validateCertificateId,
} from "@/features/assessments/server";
import { requireRole } from "@/features/auth/server";
import { jsonError, jsonOk, jsonValidationError } from "@/lib/http/responses";
import { readJsonBody, toRouteError } from "@/lib/http/route-error";
import { zodFieldErrors } from "@/lib/validations/zod-helpers";

type CertificateRouteContext = { params: Promise<{ certificateId: string }> };

/**
 * E06-U: pembaruan status keabsahan sertifikat hasil asesmen oleh Admin.
 */
export async function PATCH(request: Request, context: CertificateRouteContext) {
  try {
    await requireRole(["admin"]);

    const { certificateId } = await context.params;
    const idError = validateCertificateId(certificateId);
    if (idError) {
      return jsonError("INVALID_CERTIFICATE_ID", idError, 400);
    }

    const body = await readJsonBody(request);
    if (body === null || typeof body !== "object" || Array.isArray(body)) {
      return jsonError("INVALID_JSON", "Body permintaan tidak valid.", 400);
    }

    const parsed = updateCertificateStatusSchema.safeParse(body);
    if (!parsed.success) {
      return jsonValidationError(
        zodFieldErrors(parsed.error),
        "Periksa kembali pembaruan status sertifikat.",
      );
    }

    const certificate = await updateAssessmentCertificateStatus(certificateId, parsed.data);
    return jsonOk({ certificate });
  } catch (error) {
    return toRouteError(error);
  }
}
