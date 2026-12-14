export const MENTORSHIP_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "completed",
  "cancelled",
] as const;

export type MentorshipStatus = (typeof MENTORSHIP_STATUSES)[number];

export const MENTOR_UPDATABLE_SESSION_STATUSES = [
  "approved",
  "rejected",
  "completed",
] as const;

export type MentorUpdatableSessionStatus =
  (typeof MENTOR_UPDATABLE_SESSION_STATUSES)[number];

export type MentorAvailability = {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
};

export type MentorAvailabilitySchedule = {
  slots: MentorAvailability[];
  usesDefaultAvailability: boolean;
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
  mentorNotes?: string | null;
  createdAt: string;
  updatedAt?: string;
};

export type MentorshipSessionUpdateResult = {
  id: string;
  status: MentorshipStatus;
  mentorNotes: string | null;
  updatedAt: string;
};

export const MENTORSHIP_ALLOWED_TRANSITIONS: Record<
  MentorshipStatus,
  readonly MentorUpdatableSessionStatus[]
> = {
  pending: ["approved", "rejected"],
  approved: ["completed"],
  rejected: [],
  completed: [],
  cancelled: [],
};

export function canMentorTransitionStatus(
  currentStatus: MentorshipStatus,
  nextStatus: MentorUpdatableSessionStatus,
): boolean {
  return MENTORSHIP_ALLOWED_TRANSITIONS[currentStatus].includes(nextStatus);
}

export function canMentorEditNotes(status: MentorshipStatus): boolean {
  return status === "approved" || status === "completed";
}

export function timeStringToMinutes(value: string): number {
  const [hourStr, minuteStr] = value.slice(0, 5).split(":");
  return Number(hourStr) * 60 + Number(minuteStr);
}

export function doTimeIntervalsOverlap(
  leftStartMinutes: number,
  leftEndMinutes: number,
  rightStartMinutes: number,
  rightEndMinutes: number,
): boolean {
  return leftStartMinutes < rightEndMinutes && leftEndMinutes > rightStartMinutes;
}

export function findMentorshipScheduleConflict(
  target: Pick<
    MentorshipSessionSummary,
    "id" | "mentorId" | "sessionDate" | "startTime" | "durationMinutes"
  >,
  existingSessions: ReadonlyArray<
    Pick<
      MentorshipSessionSummary,
      "id" | "mentorId" | "sessionDate" | "startTime" | "durationMinutes" | "status"
    >
  >,
): boolean {
  const targetStart = timeStringToMinutes(target.startTime);
  const targetEnd = targetStart + target.durationMinutes;

  return existingSessions.some((session) => {
    if (session.id === target.id) return false;
    if (session.mentorId !== target.mentorId) return false;
    if (session.sessionDate !== target.sessionDate) return false;
    if (session.status !== "approved") return false;

    const existingStart = timeStringToMinutes(session.startTime);
    const existingEnd = existingStart + session.durationMinutes;
    return doTimeIntervalsOverlap(existingStart, existingEnd, targetStart, targetEnd);
  });
}

function platformDateTimeKey(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}:${values.second}`;
}

function sessionDateTimeKey(session: MentorshipSessionSummary): string {
  const time = session.startTime.slice(0, 8);
  return `${session.sessionDate}T${time.length === 5 ? `${time}:00` : time}`;
}

export function isUpcomingMentorshipSession(
  session: MentorshipSessionSummary,
  now = new Date(),
): boolean {
  return sessionDateTimeKey(session) >= platformDateTimeKey(now);
}

export function sortMentorshipSessions(
  sessions: MentorshipSessionSummary[],
  now = new Date(),
): MentorshipSessionSummary[] {
  const nowKey = platformDateTimeKey(now);

  return [...sessions].sort((left, right) => {
    const leftKey = sessionDateTimeKey(left);
    const rightKey = sessionDateTimeKey(right);
    const leftUpcoming = leftKey >= nowKey;
    const rightUpcoming = rightKey >= nowKey;

    if (leftUpcoming !== rightUpcoming) return leftUpcoming ? -1 : 1;
    const dateOrder = leftKey.localeCompare(rightKey);
    if (dateOrder !== 0) return leftUpcoming ? dateOrder : -dateOrder;
    return right.createdAt.localeCompare(left.createdAt);
  });
}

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
