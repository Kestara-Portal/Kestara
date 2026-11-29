import type { ApplicationRow, ApplicationStatus } from "@/types/database";

export const APPLICATION_STATUSES: readonly ApplicationStatus[] = [
  "submitted",
  "under_review",
  "shortlisted",
  "screening",
  "interview",
  "assessment",
  "accepted",
  "rejected",
  "withdrawn",
  "cancelled",
] as const;

export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  submitted: "Pendaftaran Masuk",
  under_review: "Sedang Ditinjau",
  shortlisted: "Masuk Shortlist",
  screening: "Seleksi Administrasi",
  interview: "Tahap Wawancara",
  assessment: "Uji Kompetensi",
  accepted: "Lolos / Diterima",
  rejected: "Tidak Lolos",
  withdrawn: "Dibatalkan Pelamar",
  cancelled: "Dibatalkan Pelamar",
};

export interface ApplicationDetail extends ApplicationRow {
  /**
   * Provisional reveal rule pending OPEN-001: identity is opened once a
   * candidate reaches the interview stage. Null while blind screening is
   * active — the UI must fall back to `candidateCode`.
   */
  applicantName: string | null;
  /** Never exposed before reveal; the account email is not part of screening. */
  applicantEmail: string | null;
  /** Masked, non-identifying code derived from the applicant id. */
  candidateCode: string;
  jobTitle: string;
  companyName: string;
}

export interface UpdateStatusResult {
  applicationId: string;
  previousStatus: ApplicationStatus;
  newStatus: ApplicationStatus;
  newStatusLabel: string;
  notificationCreated: boolean;
  message: string;
}

