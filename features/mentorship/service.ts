import type { CurrentUser } from "@/features/auth/server";
import { AppError } from "@/lib/utils/errors";
import { createClient } from "@/lib/supabase/server";

import type {
  ActiveMentor,
  MentorAvailability,
  MentorAvailabilitySchedule,
  MentorUpdatableSessionStatus,
  MentorshipSessionSummary,
  MentorshipSessionUpdateResult,
} from "./dto";
import { sortMentorshipSessions } from "./dto";
import type {
  MentorAvailabilityUpdateInput,
  MentorshipRequestInput,
  MentorshipSessionUpdateInput,
} from "./validations";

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
  mentor_notes?: string | null;
  created_at: string;
  updated_at?: string;
};

type AvailabilityRow = {
  day_of_week: number;
  start_time: string;
  end_time: string;
};

type SessionUpdateRpcRow = {
  id: string;
  status: MentorshipSessionSummary["status"];
  mentor_notes: string | null;
  updated_at: string;
};

export interface MentorshipDeps {
  listActiveMentors(): Promise<ActiveMentor[]>;
  requestSession(input: MentorshipRequestInput): Promise<{ id: string }>;
  listMySessions(): Promise<MentorshipSessionSummary[]>;
  getMyAvailability(mentorId: string): Promise<MentorAvailabilitySchedule>;
  replaceMyAvailability(slots: MentorAvailability[]): Promise<MentorAvailabilitySchedule>;
  updateSessionStatus(
    sessionId: string,
    status: MentorUpdatableSessionStatus,
  ): Promise<MentorshipSessionUpdateResult>;
  updateSessionNotes(
    sessionId: string,
    mentorNotes: string,
  ): Promise<MentorshipSessionUpdateResult>;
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
    mentorNotes: row.mentor_notes ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapAvailabilityRow(row: AvailabilityRow): MentorAvailability {
  return {
    dayOfWeek: row.day_of_week,
    startTime: row.start_time.slice(0, 5),
    endTime: row.end_time.slice(0, 5),
  };
}

function mapSessionUpdateRow(row: SessionUpdateRpcRow): MentorshipSessionUpdateResult {
  return {
    id: row.id,
    status: row.status,
    mentorNotes: row.mentor_notes ?? null,
    updatedAt: row.updated_at,
  };
}

function extractFirstRow<T>(data: unknown): T | null {
  if (Array.isArray(data)) {
    return (data[0] as T | undefined) ?? null;
  }
  if (data && typeof data === "object") {
    return data as T;
  }
  return null;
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

function mapAvailabilityError(error: RpcError): AppError {
  if (error.code === "42501" || error.message.includes("MENTORSHIP_FORBIDDEN")) {
    return new AppError(
      "Hanya mentor aktif yang dapat memperbarui jadwal ketersediaan.",
      "FORBIDDEN",
      403,
    );
  }
  if (error.message.includes("MENTORSHIP_AVAILABILITY_OVERLAP")) {
    return new AppError(
      "Slot ketersediaan pada hari yang sama tidak boleh saling bertabrakan.",
      "MENTORSHIP_AVAILABILITY_OVERLAP",
      409,
    );
  }
  if (error.message.includes("MENTORSHIP_INVALID_AVAILABILITY")) {
    return new AppError(
      "Format slot ketersediaan tidak valid. Pastikan jam selesai lebih besar daripada jam mulai.",
      "MENTORSHIP_INVALID_AVAILABILITY",
      400,
    );
  }
  return new AppError(
    "Ketersediaan jadwal gagal diperbarui. Silakan coba lagi.",
    "MENTORSHIP_AVAILABILITY_UPDATE_FAILED",
    500,
  );
}

function mapSessionUpdateError(error: RpcError, fallbackCode: string): AppError {
  if (error.message.includes("MENTORSHIP_SCHEDULE_CONFLICT")) {
    return new AppError(
      "Jadwal ini bentrok dengan sesi lain yang sudah disetujui.",
      "MENTORSHIP_SCHEDULE_CONFLICT",
      409,
    );
  }
  if (error.message.includes("MENTORSHIP_INVALID_TRANSITION")) {
    return new AppError(
      "Perubahan status sesi tidak diizinkan untuk status saat ini.",
      "MENTORSHIP_INVALID_TRANSITION",
      400,
    );
  }
  if (error.message.includes("MENTORSHIP_NOTES_NOT_ALLOWED")) {
    return new AppError(
      "Catatan bimbingan hanya dapat ditambahkan atau diperbarui pada sesi yang disetujui atau selesai.",
      "MENTORSHIP_NOTES_NOT_ALLOWED",
      400,
    );
  }
  if (error.message.includes("MENTORSHIP_INVALID_NOTES")) {
    return new AppError(
      "Catatan bimbingan harus berisi 1 hingga 2000 karakter.",
      "MENTORSHIP_INVALID_NOTES",
      400,
    );
  }
  if (error.message.includes("MENTORSHIP_INVALID_STATUS")) {
    return new AppError("Status sesi tidak valid.", "MENTORSHIP_INVALID_STATUS", 400);
  }
  if (error.message.includes("MENTORSHIP_SESSION_NOT_FOUND")) {
    return new AppError("Sesi mentorship tidak ditemukan.", "MENTORSHIP_SESSION_NOT_FOUND", 404);
  }
  if (error.code === "42501" || error.message.includes("MENTORSHIP_FORBIDDEN")) {
    return new AppError(
      "Anda tidak berwenang memperbarui sesi mentorship ini.",
      "FORBIDDEN",
      403,
    );
  }
  return new AppError(
    "Pembaruan sesi mentorship gagal disimpan. Silakan coba lagi.",
    fallbackCode,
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

    async getMyAvailability(mentorId) {
      const { data, error } = await client
        .from("mentor_availabilities")
        .select("day_of_week, start_time, end_time")
        .eq("mentor_id", mentorId)
        .order("day_of_week", { ascending: true })
        .order("start_time", { ascending: true });

      if (error) {
        throw new AppError(
          "Jadwal ketersediaan mentor gagal dimuat.",
          "MENTORSHIP_AVAILABILITY_FAILED",
          500,
        );
      }

      const slots = ((data ?? []) as unknown as AvailabilityRow[]).map(mapAvailabilityRow);
      return {
        slots,
        usesDefaultAvailability: slots.length === 0,
      };
    },

    async replaceMyAvailability(slots) {
      const { data, error } = await client.rpc("replace_mentor_availability", {
        p_slots: slots,
      });

      if (error) throw mapAvailabilityError(error);

      const mapped = ((data ?? []) as unknown as AvailabilityRow[]).map(mapAvailabilityRow);
      return {
        slots: mapped,
        usesDefaultAvailability: mapped.length === 0,
      };
    },

    async updateSessionStatus(sessionId, status) {
      const { data, error } = await client.rpc("mentor_update_mentorship_session_status", {
        p_session_id: sessionId,
        p_status: status,
      });

      if (error) throw mapSessionUpdateError(error, "MENTORSHIP_STATUS_UPDATE_FAILED");

      const row = extractFirstRow<SessionUpdateRpcRow>(data);
      if (!row) {
        throw new AppError(
          "Pembaruan status sesi mentorship gagal disimpan.",
          "MENTORSHIP_STATUS_UPDATE_FAILED",
          500,
        );
      }
      return mapSessionUpdateRow(row);
    },

    async updateSessionNotes(sessionId, mentorNotes) {
      const { data, error } = await client.rpc("mentor_update_mentorship_notes", {
        p_session_id: sessionId,
        p_mentor_notes: mentorNotes,
      });

      if (error) throw mapSessionUpdateError(error, "MENTORSHIP_NOTES_UPDATE_FAILED");

      const row = extractFirstRow<SessionUpdateRpcRow>(data);
      if (!row) {
        throw new AppError(
          "Catatan bimbingan gagal disimpan.",
          "MENTORSHIP_NOTES_UPDATE_FAILED",
          500,
        );
      }
      return mapSessionUpdateRow(row);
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

export async function getMentorAvailability(
  actor: Pick<CurrentUser, "id" | "role">,
): Promise<MentorAvailabilitySchedule> {
  if (actor.role !== "mentor") {
    throw new AppError(
      "Hanya mentor yang dapat mengakses pengaturan ketersediaan jadwal.",
      "FORBIDDEN",
      403,
    );
  }
  const client = await createClient();
  return createMentorshipDeps(client).getMyAvailability(actor.id);
}

export async function updateMentorAvailability(
  input: MentorAvailabilityUpdateInput,
  actor: Pick<CurrentUser, "id" | "role">,
): Promise<MentorAvailabilitySchedule> {
  if (actor.role !== "mentor") {
    throw new AppError(
      "Hanya mentor yang dapat memperbarui jadwal ketersediaan.",
      "FORBIDDEN",
      403,
    );
  }
  const client = await createClient();
  return createMentorshipDeps(client).replaceMyAvailability(input.slots);
}

export async function updateMentorshipSessionByMentor(
  sessionId: string,
  input: MentorshipSessionUpdateInput,
  actor: Pick<CurrentUser, "id" | "role">,
): Promise<MentorshipSessionUpdateResult> {
  if (actor.role !== "mentor") {
    throw new AppError(
      "Hanya mentor yang dapat memperbarui status atau catatan sesi mentorship.",
      "FORBIDDEN",
      403,
    );
  }

  if (input.status === "rejected" && input.mentorNotes !== undefined) {
    throw new AppError(
      "Catatan bimbingan hanya dapat ditambahkan pada sesi yang disetujui atau selesai.",
      "MENTORSHIP_NOTES_NOT_ALLOWED",
      400,
    );
  }

  const client = await createClient();
  const deps = createMentorshipDeps(client);

  let latest: MentorshipSessionUpdateResult | null = null;
  if (input.status !== undefined) {
    latest = await deps.updateSessionStatus(sessionId, input.status);
  }
  if (input.mentorNotes !== undefined) {
    latest = await deps.updateSessionNotes(sessionId, input.mentorNotes);
  }

  if (!latest) {
    throw new AppError(
      "Sertakan perubahan status atau catatan bimbingan.",
      "VALIDATION_ERROR",
      400,
    );
  }

  return latest;
}
