import { z } from "zod";

import {
  MENTOR_UPDATABLE_SESSION_STATUSES,
  doTimeIntervalsOverlap,
  timeStringToMinutes,
} from "./dto";

export const MENTORSHIP_TOPIC_MIN = 5;
export const MENTORSHIP_TOPIC_MAX = 1000;
export const MENTORSHIP_NOTES_MIN = 1;
export const MENTORSHIP_NOTES_MAX = 2000;

const TIME_HHMM_REGEX = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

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

export const mentorAvailabilitySlotSchema = z
  .object({
    dayOfWeek: z
      .number({ error: "Pilih hari ketersediaan." })
      .int("Hari tidak valid.")
      .min(0, "Hari tidak valid.")
      .max(6, "Hari tidak valid."),
    startTime: z
      .string({ error: "Isi jam mulai." })
      .regex(TIME_HHMM_REGEX, "Format jam mulai harus JJ:MM."),
    endTime: z
      .string({ error: "Isi jam selesai." })
      .regex(TIME_HHMM_REGEX, "Format jam selesai harus JJ:MM."),
  })
  .superRefine((slot, ctx) => {
    if (timeStringToMinutes(slot.endTime) <= timeStringToMinutes(slot.startTime)) {
      ctx.addIssue({
        code: "custom",
        path: ["endTime"],
        message: "Jam selesai harus lebih besar daripada jam mulai.",
      });
    }
  });

export const mentorAvailabilityUpdateSchema = z
  .object({
    slots: z
      .array(mentorAvailabilitySlotSchema, { error: "Daftar slot ketersediaan tidak valid." })
      .max(42, "Maksimal 42 slot ketersediaan dalam seminggu."),
  })
  .superRefine((data, ctx) => {
    const byDay = new Map<number, Array<{ start: number; end: number; index: number }>>();

    data.slots.forEach((slot, index) => {
      const start = timeStringToMinutes(slot.startTime);
      const end = timeStringToMinutes(slot.endTime);
      const existing = byDay.get(slot.dayOfWeek) ?? [];

      for (const item of existing) {
        if (doTimeIntervalsOverlap(item.start, item.end, start, end)) {
          ctx.addIssue({
            code: "custom",
            path: ["slots", index, "startTime"],
            message: "Slot ketersediaan pada hari yang sama tidak boleh saling bertabrakan.",
          });
          break;
        }
      }

      existing.push({ start, end, index });
      byDay.set(slot.dayOfWeek, existing);
    });
  });

export type MentorAvailabilityUpdateInput = z.infer<typeof mentorAvailabilityUpdateSchema>;

export const mentorshipSessionUpdateSchema = z
  .object({
    status: z
      .enum(MENTOR_UPDATABLE_SESSION_STATUSES, {
        error: "Status sesi hanya dapat diubah ke disetujui, ditolak, atau selesai.",
      })
      .optional(),
    mentorNotes: z
      .string({ error: "Catatan bimbingan harus berupa teks." })
      .trim()
      .min(MENTORSHIP_NOTES_MIN, "Catatan bimbingan tidak boleh kosong.")
      .max(MENTORSHIP_NOTES_MAX, "Catatan bimbingan maksimal 2000 karakter.")
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.status === undefined && data.mentorNotes === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["status"],
        message: "Sertakan perubahan status atau catatan bimbingan.",
      });
    }
  });

export type MentorshipSessionUpdateInput = z.infer<typeof mentorshipSessionUpdateSchema>;
