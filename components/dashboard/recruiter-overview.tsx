import Link from "next/link";

import { CtaLink } from "@/components/ui/cta-link";
import { EmptyState } from "@/components/ui/empty-state";
import { jobStatusLabel } from "@/lib/services/dashboard-summary";
import type { RecruiterOverview } from "@/lib/services/dashboard";

import { Panel, Stat, StatRow } from "./stat";

const rowLink =
  "inline-flex min-h-11 items-center rounded-sm text-sm font-semibold text-foreground transition-colors hover:text-brand hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

const quietLink =
  "inline-flex min-h-11 items-center rounded-sm text-sm font-semibold text-brand underline decoration-brand/40 underline-offset-4 transition-colors hover:text-brand-dark hover:decoration-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

/**
 * Recruiter dashboard: which vacancy needs a decision, and how many candidates
 * are waiting. The vacancy rows carry the action, so they are the focal point.
 */
export function RecruiterOverviewView({ overview }: { overview: RecruiterOverview }) {
  const { companies, publishedJobs, totalApplicants, awaitingReview, vacancies } = overview;
  const companyNames = companies.map((company) => company.name).join(", ");

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-foreground sm:text-3xl">Ringkasan rekrutmen</h1>
          <p className="mt-1 text-sm text-muted">
            {companies.length > 0
              ? `Lowongan dan pelamar untuk ${companyNames}.`
              : "Belum ada perusahaan yang terhubung ke akun ini."}
          </p>
        </div>
        <CtaLink href="/jobs/new">Buat lowongan</CtaLink>
      </header>

      <StatRow>
        <Stat label="Lowongan terbit" value={publishedJobs} hint="Aktif dan terlihat pelamar" />
        <Stat label="Total pelamar" value={totalApplicants} hint="Semua lamaran masuk" />
        <Stat
          label="Menunggu ditinjau"
          value={awaitingReview}
          hint="Belum ada keputusan"
          emphasis={awaitingReview > 0}
        />
      </StatRow>

      <Panel
        id="lowongan-perusahaan"
        title="Lowongan perusahaan"
        description="Jumlah pelamar per lowongan, dengan tautan langsung ke seleksi."
        action={
          <Link href="/recruiter/applications" className={quietLink}>
            Kelola semua lamaran
          </Link>
        }
      >
        {companies.length === 0 ? (
          <div className="space-y-3 p-4">
            <EmptyState
              title="Belum terhubung ke perusahaan"
              description="Daftarkan perusahaan atau tunggu verifikasi keanggotaan sebelum menerbitkan lowongan."
            />
            <CtaLink href="/dashboard/company/register">Daftarkan perusahaan</CtaLink>
          </div>
        ) : vacancies.length === 0 ? (
          <div className="space-y-3 p-4">
            <EmptyState
              title="Belum ada lowongan"
              description="Lowongan yang kamu buat untuk perusahaan ini akan muncul di sini bersama jumlah pelamarnya."
            />
            <CtaLink href="/jobs/new">Buat lowongan pertama</CtaLink>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {vacancies.map((vacancy) => (
              <li
                key={vacancy.id}
                className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <Link
                    href={`/recruiter/applicants/${vacancy.id}`}
                    className={rowLink}
                  >
                    {vacancy.title}
                  </Link>
                  <p className="text-xs text-muted">
                    {jobStatusLabel(vacancy.status)} · {vacancy.applicantCount} pelamar
                    {vacancy.awaitingReviewCount > 0
                      ? `, ${vacancy.awaitingReviewCount} menunggu ditinjau`
                      : ""}
                  </p>
                </div>
                <Link
                  href={`/recruiter/applicants/${vacancy.id}`}
                  className="inline-flex min-h-11 items-center rounded-[10px] border border-control-border bg-white px-4 text-sm font-medium text-foreground transition-colors hover:bg-brand-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  Buka seleksi
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
