import Link from "next/link";

import { EmptyState } from "@/components/ui/empty-state";

import {
  MENTORSHIP_STATUS_LABELS,
  type MentorshipSessionSummary,
} from "../dto";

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
}: {
  sessions: MentorshipSessionSummary[];
  viewerRole: "jobseeker" | "mentor";
}) {
  const isJobseeker = viewerRole === "jobseeker";
  return (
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

      {sessions.length === 0 ? (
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
          {sessions.map((session) => (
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
                <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800">
                  {MENTORSHIP_STATUS_LABELS[session.status]}
                </span>
              </div>
              <p className="mt-3 text-sm font-medium text-foreground">
                {formatSessionDate(session.sessionDate)} pukul {formatTime(session.startTime)}
              </p>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted">
                {session.topic}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
