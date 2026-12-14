import type { CurrentUser } from "@/features/auth/server";
import { createClient } from "@/lib/supabase/server";
import { AppError } from "@/lib/utils/errors";

import type { MentorshipSessionStatus } from "./constants";
import {
  sortMentorshipSessions,
  type ActiveMentor,
  type CancelMentorshipSessionResult,
  type MentorAvailability,
  type MentorshipSessionSummary,
  type SoftDeleteMentorshipSessionResult,
} from "./dto";
import { validateSessionId, type MentorshipRequestInput } from "./validations";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

type RpcError = { code?: string; message: string };

type MentorRpcRow = {
  mentor_id: string;
  mentor_name: string;
  availability: unknown;
  uses_default_availability: boolean;
};

type SessionRpcRow = {
  id: string;
  jobseeker_id: string;
  jobseeker_name: string;
  mentor_id: string;
  mentor_name: string;
  session_date: string;
  start_time: string;
  duration_minutes: number;
  topic: string;
  status: MentorshipSessionSummary["status"];
  created_at: string;
};

export interface MentorshipDeps {
  listActiveMentors(): Promise<ActiveMentor[]>;
  requestSession(input: MentorshipRequestInput): Promise<{ id: string }>;
  listMySessions(): Promise<MentorshipSessionSummary[]>;
}

export interface RpcErrorLike {
  code?: string | null;
  message?: string | null;
}

export interface RpcResponse<T> {
  data: T | null;
  error: RpcErrorLike | null;
}

export interface MentorshipActionDeps {
  callCancelRpc: (
    sessionId: string,
    reason: string | null,
  ) => Promise<RpcResponse<CancelMentorshipSessionResult>>;
  callSoftDeleteRpc: (
    sessionId: string,
  ) => Promise<RpcResponse<SoftDeleteMentorshipSessionResult>>;
}

function mapMentor(row: MentorRpcRow): ActiveMentor {
  const availability = Array.isArray(row.availability)
    ? (row.availability as MentorAvailability[])
    : [];
  return {
    id: row.mentor_id,
    fullName: row.mentor_name,
    availability,
    usesDefaultAvailability: row.uses_default_availability,
  };
}

function mapSession(row: SessionRpcRow): MentorshipSessionSummary {
  return {
    id: row.id,
    jobseekerId: row.jobseeker_id,
    jobseekerName: row.jobseeker_name,
    mentorId: row.mentor_id,
    mentorName: row.mentor_name,
    sessionDate: row.session_date,
    startTime: row.start_time,
    durationMinutes: row.duration_minutes,
    topic: row.topic,
    status: row.status,
    createdAt: row.created_at,
  };
}

function mapRequestError(error: RpcError): AppError {
  if (error.message.includes("MENTORSHIP_OUTSIDE_AVAILABILITY")) {
    return new AppError(
      "Jadwal yang dipilih berada di luar ketersediaan mentor. Pilih hari dan jam lain.",
      "MENTORSHIP_OUTSIDE_AVAILABILITY",
      400,
    );
  }
  if (error.message.includes("MENTORSHIP_SLOT_TAKEN")) {
    return new AppError(
      "Slot waktu tersebut baru saja terisi. Silakan pilih jadwal lain.",
      "MENTORSHIP_SLOT_TAKEN",
      409,
    );
  }
  if (error.message.includes("MENTORSHIP_MENTOR_UNAVAILABLE")) {
    return new AppError(
      "Mentor tidak tersedia atau akunnya tidak aktif. Pilih mentor lain.",
      "MENTORSHIP_MENTOR_UNAVAILABLE",
      404,
    );
  }
  if (error.code === "42501" || error.message.includes("MENTORSHIP_FORBIDDEN")) {
    return new AppError(
      "Hanya pencari kerja yang dapat mengajukan sesi mentorship.",
      "FORBIDDEN",
      403,
    );
  }
  if (error.message.includes("MENTORSHIP_INVALID_SLOT")) {
    return new AppError(
      "Tanggal atau jam sesi tidak valid. Pilih tanggal mendatang dan slot awal jam.",
      "MENTORSHIP_INVALID_SLOT",
      400,
    );
  }
  return new AppError(
    "Permintaan mentorship gagal disimpan. Silakan coba lagi.",
    "MENTORSHIP_CREATE_FAILED",
    500,
  );
}

export function createMentorshipDeps(client: SupabaseClient): MentorshipDeps {
  return {
    async listActiveMentors() {
      const { data, error } = await client.rpc("list_active_mentors");
      if (error) {
        throw new AppError(
          "Daftar mentor gagal dimuat. Silakan coba lagi.",
          "MENTOR_LIST_FAILED",
          500,
        );
      }
      return ((data ?? []) as unknown as MentorRpcRow[]).map(mapMentor);
    },

    async requestSession(input) {
      const { data, error } = await client.rpc("create_mentorship_session", {
        p_mentor_id: input.mentorId,
        p_session_date: input.date,
        p_start_time: input.time,
        p_topic: input.topic,
      });

      if (error) throw mapRequestError(error);
      if (typeof data !== "string") {
        throw new AppError(
          "Permintaan mentorship gagal disimpan. Silakan coba lagi.",
          "MENTORSHIP_CREATE_FAILED",
          500,
        );
      }
      return { id: data };
    },

    async listMySessions() {
      const { data, error } = await client.rpc("get_my_mentorship_sessions");
      if (error) {
        throw new AppError(
          "Daftar sesi mentorship gagal dimuat.",
          "MENTORSHIP_SESSIONS_FAILED",
          500,
        );
      }
      return ((data ?? []) as unknown as SessionRpcRow[]).map(mapSession);
    },
  };
}

export async function getActiveMentors(): Promise<ActiveMentor[]> {
  const client = await createClient();
  return createMentorshipDeps(client).listActiveMentors();
}

export async function requestMentorshipSession(
  input: MentorshipRequestInput,
  actor: Pick<CurrentUser, "id" | "role">,
): Promise<{ id: string }> {
  if (actor.role !== "jobseeker") {
    throw new AppError(
      "Hanya pencari kerja yang dapat mengajukan sesi mentorship.",
      "FORBIDDEN",
      403,
    );
  }
  const client = await createClient();
  return createMentorshipDeps(client).requestSession(input);
}

export async function getMyMentorshipSessions(
  actor: Pick<CurrentUser, "id" | "role">,
): Promise<MentorshipSessionSummary[]> {
  if (actor.role !== "jobseeker" && actor.role !== "mentor") {
    throw new AppError(
      "Daftar sesi mentorship hanya tersedia untuk pencari kerja dan mentor.",
      "FORBIDDEN",
      403,
    );
  }
  const client = await createClient();
  const sessions = await createMentorshipDeps(client).listMySessions();
  const participatingSessions = sessions.filter((session) =>
    actor.role === "jobseeker"
      ? session.jobseekerId === actor.id
      : session.mentorId === actor.id,
  );
  return sortMentorshipSessions(participatingSessions);
}

/**
 * KP-112 / E07-D: Server-side use cases for cancelling and soft-deleting
 * mentorship sessions via SECURITY INVOKER PostgreSQL RPCs.
 */

function assertActorCanManageSession(actor: CurrentUser): void {
  if (actor.accountStatus !== "active") {
    throw new AppError(
      "Akun Anda tidak aktif dan tidak dapat mengelola sesi bimbingan.",
      "FORBIDDEN",
      403,
    );
  }
  if (actor.role !== "jobseeker" && actor.role !== "mentor") {
    throw new AppError(
      "Hanya Mentor atau Pencari Kerja yang dapat mengelola sesi bimbingan.",
      "FORBIDDEN",
      403,
    );
  }
}

/**
 * Maps PostgreSQL RPC error codes/messages from `20261214110000_kp112_mentorship_cancel_soft_delete.sql`
 * to HTTP status codes:
 * - SQLSTATE 42501 / FORBIDDEN -> 403
 * - NOT_FOUND -> 404
 * - CONFLICT_PAST_START / CONFLICT_ALREADY_DELETED / CONFLICT_STATUS -> 409
 * - VALIDATION_ERROR -> 400
 */
function mapRpcError(error: RpcErrorLike, action: "cancel" | "delete"): never {
  const message = error.message ?? "";

  if (message.includes("NOT_FOUND")) {
    throw new AppError("Sesi bimbingan tidak ditemukan.", "NOT_FOUND", 404);
  }
  if (error.code === "42501" || message.includes("FORBIDDEN")) {
    throw new AppError(
      "Anda tidak memiliki izin untuk mengelola sesi bimbingan ini.",
      "FORBIDDEN",
      403,
    );
  }
  if (message.includes("CONFLICT_PAST_START")) {
    throw new AppError(
      "Sesi bimbingan tidak dapat dibatalkan karena waktu mulai sudah terlewati.",
      "CONFLICT_PAST_START",
      409,
    );
  }
  if (message.includes("CONFLICT_ALREADY_DELETED")) {
    throw new AppError(
      "Sesi bimbingan sudah dihapus sebelumnya.",
      "CONFLICT_ALREADY_DELETED",
      409,
    );
  }
  if (message.includes("CONFLICT_STATUS")) {
    throw new AppError(
      action === "cancel"
        ? "Sesi dengan status saat ini tidak dapat dibatalkan."
        : "Hanya sesi berstatus dibatalkan atau ditolak yang dapat dihapus.",
      "CONFLICT_STATUS",
      409,
    );
  }
  if (message.includes("VALIDATION_ERROR")) {
    throw new AppError(
      "Data permintaan sesi bimbingan tidak valid.",
      "VALIDATION_ERROR",
      400,
    );
  }

  throw new AppError(
    action === "cancel"
      ? "Gagal membatalkan sesi bimbingan."
      : "Gagal menghapus sesi bimbingan.",
    "MENTORSHIP_ACTION_FAILED",
    500,
  );
}

export async function supabaseMentorshipDeps(): Promise<MentorshipActionDeps> {
  const supabase = await createClient();

  return {
    async callCancelRpc(sessionId, reason) {
      const { data, error } = await supabase.rpc("cancel_mentorship_session", {
        p_session_id: sessionId,
        p_reason: reason,
      });

      const row = Array.isArray(data) ? data[0] : data;
      return {
        data: row
          ? {
              id: String(row.id),
              status: "cancelled" as const,
              cancelledAt: String(row.cancelled_at),
              cancelledBy: String(row.cancelled_by),
              cancellationReason: row.cancellation_reason ?? null,
            }
          : null,
        error,
      };
    },

    async callSoftDeleteRpc(sessionId) {
      const { data, error } = await supabase.rpc(
        "soft_delete_mentorship_session",
        {
          p_session_id: sessionId,
        },
      );

      const row = Array.isArray(data) ? data[0] : data;
      return {
        data: row
          ? {
              id: String(row.id),
              status: row.status as MentorshipSessionStatus,
              deletedAt: String(row.deleted_at),
              deletedBy: String(row.deleted_by),
            }
          : null,
        error,
      };
    },
  };
}

export async function cancelMentorshipSession(
  sessionId: string,
  actor: CurrentUser,
  options: { reason: string | null },
  deps?: MentorshipActionDeps,
): Promise<CancelMentorshipSessionResult> {
  assertActorCanManageSession(actor);

  const idError = validateSessionId(sessionId);
  if (idError) {
    throw new AppError(idError, "BAD_REQUEST", 400);
  }

  const resolvedDeps = deps ?? (await supabaseMentorshipDeps());
  const { data, error } = await resolvedDeps.callCancelRpc(
    sessionId.trim(),
    options.reason,
  );

  if (error) {
    mapRpcError(error, "cancel");
  }

  if (!data) {
    throw new AppError(
      "Sesi bimbingan tidak dapat dibatalkan.",
      "CONFLICT_STATUS",
      409,
    );
  }

  return data;
}

export async function softDeleteMentorshipSession(
  sessionId: string,
  actor: CurrentUser,
  deps?: MentorshipActionDeps,
): Promise<SoftDeleteMentorshipSessionResult> {
  assertActorCanManageSession(actor);

  const idError = validateSessionId(sessionId);
  if (idError) {
    throw new AppError(idError, "BAD_REQUEST", 400);
  }

  const resolvedDeps = deps ?? (await supabaseMentorshipDeps());
  const { data, error } = await resolvedDeps.callSoftDeleteRpc(sessionId.trim());

  if (error) {
    mapRpcError(error, "delete");
  }

  if (!data) {
    throw new AppError(
      "Sesi bimbingan tidak dapat dihapus.",
      "CONFLICT_STATUS",
      409,
    );
  }

  return data;
}
