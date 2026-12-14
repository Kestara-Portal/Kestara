import { z } from "zod";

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
