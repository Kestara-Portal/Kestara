export const MENTORSHIP_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "completed",
  "cancelled",
] as const;

export type MentorshipStatus = (typeof MENTORSHIP_STATUSES)[number];

export type MentorAvailability = {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
};

export type ActiveMentor = {
  id: string;
  fullName: string;
  availability: MentorAvailability[];
  usesDefaultAvailability: boolean;
};

export type MentorshipSessionSummary = {
  id: string;
  jobseekerId: string;
  jobseekerName: string;
  mentorId: string;
  mentorName: string;
  sessionDate: string;
  startTime: string;
  durationMinutes: number;
  topic: string;
  status: MentorshipStatus;
  createdAt: string;
};

export const MENTORSHIP_STATUS_LABELS: Record<MentorshipStatus, string> = {
  pending: "Menunggu Persetujuan",
  approved: "Disetujui",
  rejected: "Ditolak",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};

export const MENTORSHIP_DAY_LABELS = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
] as const;

export const DEFAULT_MENTOR_AVAILABILITY: MentorAvailability[] = [1, 2, 3, 4, 5].map(
  (dayOfWeek) => ({ dayOfWeek, startTime: "09:00", endTime: "17:00" }),
);
