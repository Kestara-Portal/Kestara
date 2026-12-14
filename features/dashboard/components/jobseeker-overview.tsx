import Link from "next/link";

import { CtaLink } from "@/components/ui/cta-link";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDate } from "../summary";
import type { JobseekerOverview } from "../service";
import { MentorshipSessionsPanel, type MentorshipSessionSummary } from "@/features/mentorship";

import { ApplicationStatusBadge } from "./status-badge";
import { Panel, Stat, StatRow } from "./stat";

const rowLink =
  "inline-flex min-h-11 items-center rounded-sm text-sm font-semibold text-foreground transition-colors hover:text-brand hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

const quietLink =
  "inline-flex min-h-11 items-center rounded-sm text-sm font-semibold text-brand underline decoration-brand/40 underline-offset-4 transition-colors hover:text-brand-dark hover:decoration-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

/**
 * Jobseeker dashboard: what happened to my applications, and what should I do
 * next. The application list is the focal point; the metrics are context.
 */
export function JobseekerOverviewView({
  firstName,
  overview,
  mentorshipSessions,
}: {
  firstName: string;
  overview: JobseekerOverview;
  mentorshipSessions: MentorshipSessionSummary[];
}) {
  const { counts, recentApplications, completeness, latestVacancies } = overview;
  const profileIncomplete = completeness.missing.length > 0;

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-bold text-foreground sm:text-3xl">
          Ringkasan lamaran
        </h1>
        <p className="mt-1 text-sm text-muted">
          Halo {firstName}, ini status lamaranmu dan lowongan yang baru dibuka.
        </p>
      </header>

      <StatRow>
        <Stat label="Total lamaran" value={counts.total} />
        <Stat
          label="Sedang ditinjau"
          value={counts.inReview}
          hint="Termasuk yang masuk shortlist"
          emphasis={counts.inReview > 0}
        />
        <Stat
          label="Lanjut tahap"
          value={counts.progressed}
          hint="Wawancara, uji kompetensi, atau diterima"
        />
      </StatRow>

      <MentorshipSessionsPanel sessions={mentorshipSessions} viewerRole="jobseeker" />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-line bg-white px-4 py-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">
            Profil terisi {completeness.completed} dari {completeness.total} bagian
          </p>
          <p className="mt-0.5 text-sm text-muted">
            {profileIncomplete
              ? `Belum diisi: ${completeness.missing.join(", ")}.`
              : "Semua bagian profil sudah terisi."}
          </p>
        </div>
        {profileIncomplete ? (
          <CtaLink href="/profile" variant="secondary">
            Lengkapi profil
          </CtaLink>
        ) : (
          <CtaLink href="/profile" variant="ghost">
            Buka profil
          </CtaLink>
        )}
      </div>

      <Panel
        id="lamaran-terbaru"
        title="Lamaran terbaru"
        description="Lima lamaran terakhir yang kamu kirim."
        action={
          <Link href="/dashboard/jobseeker/applications" className={quietLink}>
            Lihat semua lamaran
          </Link>
        }
      >
        {recentApplications.length === 0 ? (
          <div className="space-y-3 p-4">
            <EmptyState
              title="Belum ada lamaran"
              description="Lamaran yang kamu kirim dari halaman lowongan akan muncul di sini beserta statusnya."
            />
            <CtaLink href="/lowongan">Cari lowongan</CtaLink>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {recentApplications.map((application) => (
              <li
                key={application.id}
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3"
              >
                <div className="min-w-0">
                  <Link href={`/jobs/${application.jobId}`} className={rowLink}>
                    {application.jobTitle}
                  </Link>
                  <p className="text-xs text-muted">
                    {application.companyName ?? "Perusahaan mitra"}
                    {formatDate(application.appliedAt)
                      ? `, dikirim ${formatDate(application.appliedAt)}`
                      : ""}
                  </p>
                </div>
                <ApplicationStatusBadge status={application.status} />
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel
        id="lowongan-terbaru"
        title="Lowongan terbaru"
        description="Lima lowongan yang paling baru diterbitkan."
        action={
          <Link href="/lowongan" className={quietLink}>
            Semua lowongan
          </Link>
        }
      >
        {latestVacancies.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="Belum ada lowongan terbit"
              description="Lowongan yang diterbitkan rekruter akan muncul di sini. Cek kembali nanti."
            />
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {latestVacancies.map((vacancy) => (
              <li key={vacancy.id} className="px-4 py-3">
                <Link href={`/jobs/${vacancy.id}`} className={rowLink}>
                  {vacancy.title}
                </Link>
                <p className="text-xs text-muted">
                  {[vacancy.companyName, vacancy.location].filter(Boolean).join(" · ") ||
                    "Perusahaan mitra"}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
