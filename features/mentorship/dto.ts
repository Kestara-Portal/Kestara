import {
  MENTORSHIP_SESSION_STATUSES,
  type MentorshipSessionStatus,
} from "./constants";

export const MENTORSHIP_STATUSES = MENTORSHIP_SESSION_STATUSES;
export type MentorshipStatus = MentorshipSessionStatus;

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

export interface MentorshipSessionParticipants {
  jobseekerId: string;
  mentorId: string;
}

export interface CancelMentorshipSessionResult {
  id: string;
  status: "cancelled";
  cancelledAt: string;
  cancelledBy: string;
  cancellationReason: string | null;
}

export interface SoftDeleteMentorshipSessionResult {
  id: string;
  status: MentorshipSessionStatus;
  deletedAt: string;
  deletedBy: string;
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
