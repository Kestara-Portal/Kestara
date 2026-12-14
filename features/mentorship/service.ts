import type { CurrentUser } from "@/features/auth/server";
import { AppError } from "@/lib/utils/errors";
import { createClient } from "@/lib/supabase/server";

import type {
  ActiveMentor,
  MentorAvailability,
  MentorshipSessionSummary,
} from "./dto";
import { sortMentorshipSessions } from "./dto";
import type { MentorshipRequestInput } from "./validations";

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
