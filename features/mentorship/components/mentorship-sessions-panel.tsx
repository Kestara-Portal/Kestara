"use client";

import Link from "next/link";
import { useState } from "react";

import { EmptyState } from "@/components/ui/empty-state";
import { ForumDiscussionPanel } from "@/features/forum";

import { MENTORSHIP_STATUS_LABELS } from "../constants";
import {
  isUpcomingMentorshipSession,
  sortMentorshipSessions,
  type MentorshipSessionSummary,
} from "../dto";
import { SessionCancelDeleteActions } from "./session-cancel-delete-actions";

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

function toScheduledStartIso(session: MentorshipSessionSummary): string {
  return `${session.sessionDate}T${formatTime(session.startTime)}:00+07:00`;
}

export function MentorshipSessionsPanel({
  sessions,
  viewerRole,
}: {
  sessions: MentorshipSessionSummary[];
  viewerRole: "jobseeker" | "mentor";
}) {
  const [sessionList, setSessionList] =
    useState<MentorshipSessionSummary[]>(sessions);

  const isJobseeker = viewerRole === "jobseeker";
  const now = new Date();
  const sortedSessions = sortMentorshipSessions(sessionList, now);
  const nearestUpcomingId = sortedSessions.find((session) =>
    isUpcomingMentorshipSession(session, now),
  )?.id;

  const statusStyles: Record<MentorshipSessionSummary["status"], string> = {
    requested: "border-amber-200 bg-amber-50 text-amber-800",
    pending: "border-amber-200 bg-amber-50 text-amber-800",
    approved: "border-emerald-200 bg-emerald-50 text-emerald-800",
    rejected: "border-rose-200 bg-rose-50 text-rose-800",
    completed: "border-line bg-slate-50 text-muted",
    cancelled: "border-line bg-slate-50 text-muted",
  };

  function handleSessionCancelled(sessionId: string) {
    setSessionList((prev) =>
      prev.map((item) =>
        item.id === sessionId ? { ...item, status: "cancelled" } : item,
      ),
    );
  }

  function handleSessionDeleted(sessionId: string) {
    setSessionList((prev) => prev.filter((item) => item.id !== sessionId));
  }

  return (
    <div className="space-y-8">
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
                ? "Pantau jadwal yang Anda ajukan dan keputusan mentor."
                : "Permintaan sesi yang ditujukan kepada Anda."}
            </p>
          </div>
          {isJobseeker ? (
            <Link
              href="/mentorship/request"
              className="inline-flex min-h-11 items-center rounded-[10px] bg-brand px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              Ajukan bimbingan
            </Link>
          ) : null}
        </div>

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
            {sortedSessions.map((session) => {
              const counterpartName = isJobseeker
                ? session.mentorName
                : session.jobseekerName;

              return (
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
                        {counterpartName}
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
                    {formatSessionDate(session.sessionDate)} pukul{" "}
                    {formatTime(session.startTime)}
                  </p>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted">
                    {session.topic}
                  </p>
                  <div className="mt-4 border-t border-line pt-3">
                    <SessionCancelDeleteActions
                      sessionId={session.id}
                      status={session.status}
                      scheduledStart={toScheduledStartIso(session)}
                      sessionTitle={`sesi bersama ${counterpartName}`}
                      showStatusBadge={false}
                      onCancelled={() => handleSessionCancelled(session.id)}
                      onDeleted={() => handleSessionDeleted(session.id)}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <ForumDiscussionPanel />
    </div>
  );
}
