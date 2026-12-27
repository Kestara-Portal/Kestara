"use client";

import { useState } from "react";
import Link from "next/link";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ForumDiscussionPanel } from "@/features/forum";
import { apiRequest } from "@/lib/client/api";

import {
  MENTORSHIP_STATUS_LABELS,
  isUpcomingMentorshipSession,
  sortMentorshipSessions,
  type MentorAvailabilitySchedule,
  type MentorshipSessionSummary,
  type MentorshipSessionUpdateResult,
} from "../dto";
import { MentorAvailabilityEditor } from "./mentor-availability-editor";
import { MentorSessionActions } from "./mentor-session-actions";

function formatSessionDate(value: string) {
  const date = new Date(`${value}T12:00:00`);
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

function formatTime(value: string) {
  return value.slice(0, 5);
}

export function MentorshipSessionsPanel({
  sessions,
  viewerRole,
  initialAvailability,
}: {
  sessions: MentorshipSessionSummary[];
  viewerRole: "jobseeker" | "mentor";
  initialAvailability?: MentorAvailabilitySchedule;
}) {
  const isJobseeker = viewerRole === "jobseeker";
  const [sessionList, setSessionList] = useState<MentorshipSessionSummary[]>(sessions);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const now = new Date();
  const sortedSessions = sortMentorshipSessions(sessionList, now);
  const nearestUpcomingId = sortedSessions.find((session) =>
    isUpcomingMentorshipSession(session, now),
  )?.id;

  const statusStyles: Record<MentorshipSessionSummary["status"], string> = {
    pending: "border-amber-200 bg-amber-50 text-amber-800",
    approved: "border-emerald-200 bg-emerald-50 text-emerald-800",
    rejected: "border-rose-200 bg-rose-50 text-rose-800",
    completed: "border-line bg-slate-50 text-muted",
    cancelled: "border-line bg-slate-50 text-muted",
  };

  function handleSessionUpdated(updated: MentorshipSessionUpdateResult) {
    setSessionList((prev) =>
      prev.map((item) =>
        item.id === updated.id
          ? {
              ...item,
              status: updated.status,
              mentorNotes: updated.mentorNotes,
              updatedAt: updated.updatedAt,
            }
          : item,
      ),
    );
  }

  async function handleRefreshSessions() {
    if (refreshing) return;
    setRefreshError(null);
    setRefreshing(true);

    const result = await apiRequest<{ sessions: MentorshipSessionSummary[] }>(
      "/api/mentorship/sessions",
      { method: "GET" },
    );
    setRefreshing(false);

    if (!result.ok) {
      setRefreshError(result.message);
      return;
    }

    setSessionList(result.data.sessions);
  }

  return (
    <div className="space-y-8">
      {!isJobseeker && initialAvailability ? (
        <MentorAvailabilityEditor initialSchedule={initialAvailability} />
      ) : null}

      <section aria-labelledby="mentorship-sessions-heading" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2
              id="mentorship-sessions-heading"
              className="text-lg font-semibold text-foreground"
            >
              {isJobseeker ? "Sesi bimbingan karir" : "Permintaan mentorship"}
            </h2>
            <p className="mt-0.5 text-sm text-muted">
              {isJobseeker
                ? "Pantau jadwal yang Anda ajukan, keputusan mentor, dan catatan bimbingan."
                : "Kelola persetujuan permintaan sesi dan catatan hasil bimbingan."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              loading={refreshing}
              onClick={() => void handleRefreshSessions()}
            >
              {refreshing ? "Memuat ulang..." : "Muat ulang jadwal"}
            </Button>
            {isJobseeker ? (
              <Link
                href="/mentorship/request"
                className="inline-flex min-h-11 items-center rounded-[10px] bg-brand px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                Ajukan bimbingan
              </Link>
            ) : null}
          </div>
        </div>

        {refreshError ? <Alert tone="error">{refreshError}</Alert> : null}

        {sortedSessions.length === 0 ? (
          <div className="space-y-3 rounded-[14px] border border-line bg-white p-4">
            <EmptyState
              title={isJobseeker ? "Belum ada sesi bimbingan" : "Belum ada permintaan sesi"}
              description={
                isJobseeker
                  ? "Permintaan yang Anda ajukan akan tampil di sini beserta statusnya."
                  : "Saat pencari kerja mengajukan jadwal, permintaannya akan tampil di sini."
              }
            />
          </div>
        ) : (
          <ul className="space-y-3">
            {sortedSessions.map((session) => (
              <li
                key={session.id}
                className="rounded-[14px] border border-line bg-white p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                      {isJobseeker ? "Mentor" : "Pencari kerja"}
                    </p>
                    <h3 className="mt-1 truncate font-semibold text-foreground">
                      {isJobseeker ? session.mentorName : session.jobseekerName}
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {session.id === nearestUpcomingId ? (
                      <span className="rounded-full bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand-dark">
                        Sesi Terdekat
                      </span>
                    ) : null}
                    <span
                      className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${statusStyles[session.status]}`}
                    >
                      {MENTORSHIP_STATUS_LABELS[session.status]}
                    </span>
                  </div>
                </div>
                <p className="mt-3 text-sm font-medium text-foreground">
                  {formatSessionDate(session.sessionDate)} pukul {formatTime(session.startTime)} ({session.durationMinutes} menit)
                </p>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted">
                  {session.topic}
                </p>

                {session.mentorNotes ? (
                  <div className="mt-3 rounded-[12px] border border-brand/20 bg-brand-soft/40 p-3.5">
                    <p className="text-xs font-semibold uppercase tracking-wide text-brand-dark">
                      Catatan hasil bimbingan
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-foreground">
                      {session.mentorNotes}
                    </p>
                  </div>
                ) : isJobseeker &&
                  (session.status === "approved" || session.status === "completed") ? (
                  <p className="mt-3 text-xs text-muted">
                    Belum ada catatan hasil bimbingan dari mentor.
                  </p>
                ) : null}

                {!isJobseeker ? (
                  <MentorSessionActions
                    session={session}
                    onUpdated={handleSessionUpdated}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
      <ForumDiscussionPanel />
    </div>
  );
}
