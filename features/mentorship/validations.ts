
import { z } from "zod";

import {
  CANCELLATION_REASON_MAX,
  CANCELLABLE_SESSION_STATUSES,
  SOFT_DELETABLE_SESSION_STATUSES,
} from "./constants";

export const MENTORSHIP_TOPIC_MIN = 5;
export const MENTORSHIP_TOPIC_MAX = 1000;

export const mentorshipRequestSchema = z.object({
  mentorId: z.uuid({ error: "Pilih mentor yang akan diajak bimbingan." }),
  date: z.iso.date({ error: "Pilih tanggal sesi yang valid." }),
  time: z
    .string({ error: "Pilih jam sesi." })
    .regex(/^(?:[01]\d|2[0-3]):00$/, "Pilih slot sesi satu jam pada awal jam."),
  topic: z
    .string({ error: "Isi topik bimbingan karir." })
    .trim()
    .min(MENTORSHIP_TOPIC_MIN, "Topik bimbingan minimal 5 karakter.")
    .max(MENTORSHIP_TOPIC_MAX, "Topik bimbingan maksimal 1000 karakter."),
});

export type MentorshipRequestInput = z.infer<typeof mentorshipRequestSchema>;

export function validateSessionId(value: unknown): string | null {
  if (typeof value !== "string" || value.trim() === "") {
    return "ID sesi bimbingan wajib diisi.";
  }

  if (!z.uuid().safeParse(value).success) {
    return "Format ID sesi bimbingan tidak valid.";
  }

  return null;
}

const cancelSessionSchema = z.object({
  reason: z.string().trim()
    .max(CANCELLATION_REASON_MAX, "Alasan pembatalan maksimal 500 karakter.")
    .optional()
    .transform((value) => value || null),
});

export type CancelSessionInput = z.infer<typeof cancelSessionSchema>;

export function validateCancelSession(value: unknown): {
  success: true;
  data: CancelSessionInput;
} | {
  success: false;
  fieldErrors: Record<string, string>;
} {
  const parsed = cancelSessionSchema.safeParse(value ?? {});

  if (parsed.success) {
    return { success: true, data: parsed.data };
  }

  const fieldErrors: Record<string, string> = {};

  for (const issue of parsed.error.issues) {
    const field = String(issue.path[0] ?? "reason");
    fieldErrors[field] ??= issue.message;
  }

  return { success: false, fieldErrors };
}

export function canCancelSessionStatus(status: string): boolean {
  return CANCELLABLE_SESSION_STATUSES.includes(
    status as (typeof CANCELLABLE_SESSION_STATUSES)[number],
  );
}

export function canSoftDeleteSessionStatus(status: string): boolean {
  return SOFT_DELETABLE_SESSION_STATUSES.includes(
    status as (typeof SOFT_DELETABLE_SESSION_STATUSES)[number],
  );
}

export function canCancelSessionAt(
  status: string,
  scheduledStart: string,
  now: Date = new Date(),
): boolean {
  if (!canCancelSessionStatus(status)) return false;

  const scheduledTime = new Date(scheduledStart).getTime();
  return Number.isFinite(scheduledTime) && scheduledTime > now.getTime();
}

export interface MentorshipParticipants {
  jobseekerId: string;
  mentorId: string;
}

export function isSessionParticipant(
  participants: MentorshipParticipants,
  userId: string,
): boolean {
  return (
    participants.jobseekerId === userId ||
    participants.mentorId === userId
  );
}

export function getCancellationNotificationRecipient(
  participants: MentorshipParticipants,
  actorId: string,
): string | null {
  if (participants.jobseekerId === actorId) return participants.mentorId;
  if (participants.mentorId === actorId) return participants.jobseekerId;
  return null;
}
