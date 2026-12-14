export const MENTORSHIP_SESSION_STATUSES = [
  "requested",
  "pending",
  "approved",
  "rejected",
  "cancelled",
  "completed",
] as const;

export type MentorshipSessionStatus =
  (typeof MENTORSHIP_SESSION_STATUSES)[number];

export const CANCELLABLE_SESSION_STATUSES:
  readonly MentorshipSessionStatus[] = [
    "requested",
    "pending",
    "approved",
  ];

export const SOFT_DELETABLE_SESSION_STATUSES:
  readonly MentorshipSessionStatus[] = [
    "cancelled",
    "rejected",
  ];

export const MENTORSHIP_STATUS_LABELS: Record<
  MentorshipSessionStatus,
  string
> = {
  requested: "Menunggu Persetujuan",
  pending: "Menunggu Persetujuan",
  approved: "Disetujui",
  rejected: "Ditolak",
  cancelled: "Dibatalkan",
  completed: "Selesai",
};

export const MENTORSHIP_CANCELLED_NOTIFICATION_TYPE = "mentorship_cancelled";

export const CANCELLATION_REASON_MAX = 500;
