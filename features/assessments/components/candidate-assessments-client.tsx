"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { EmptyState } from "@/components/ui/empty-state";
import { inputClasses } from "@/components/ui/form-field";

import {
  assessmentDurationLabel,
  certificateStatusLabel,
  formatAssessmentDate,
  type AssessmentCertificateDTO,
  type CandidateAssessmentSummaryDTO,
  type CandidateAttemptSummaryDTO,
} from "../dto";

function SearchIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4 text-muted"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

function AwardIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4 shrink-0 text-brand"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="8" r="5" />
      <path d="M9 12.5 7 21l5-2.5L17 21l-2-8.5" />
    </svg>
  );
}

export function CandidateAssessmentsClient({
  assessments,
  attempts,
  certificates,
}: {
  assessments: CandidateAssessmentSummaryDTO[];
  attempts: CandidateAttemptSummaryDTO[];
  certificates: AssessmentCertificateDTO[];
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const categories = useMemo(
    () => [...new Set(assessments.map((item) => item.category))].sort(),
    [assessments],
  );

  const filteredAssessments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return assessments.filter((item) => {
      if (categoryFilter !== "all" && item.category !== categoryFilter) return false;
      if (q.length === 0) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.skillTag?.toLowerCase().includes(q) ?? false) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [assessments, searchQuery, categoryFilter]);

  const activeCertificatesCount = certificates.filter((c) => c.status === "active").length;

  return (
    <div className="space-y-8">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-[14px] border border-line bg-white px-4 py-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Asesmen Tersedia
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
            {assessments.length}
          </p>
        </div>
        <div className="rounded-[14px] border border-line bg-white px-4 py-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Asesmen Selesai
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
            {attempts.length}
          </p>
        </div>
        <div className="rounded-[14px] border border-line bg-white px-4 py-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Sertifikat Aktif
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-brand">
            {activeCertificatesCount}
          </p>
        </div>
      </div>

      <section aria-labelledby="candidate-assessments-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="candidate-assessments-heading" className="text-lg font-bold text-foreground">
            Daftar Tes Keterampilan
          </h2>
        </div>

        <div className="grid gap-3 rounded-[14px] border border-line bg-white p-4 sm:grid-cols-[1fr_220px]">
          <div className="relative">
            <label htmlFor="candidate-assessment-search" className="sr-only">
              Cari tes keterampilan
            </label>
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center">
              <SearchIcon />
            </span>
            <input
              id="candidate-assessment-search"
              type="search"
              className={`${inputClasses} pl-9`}
              placeholder="Cari judul tes, kategori, atau keahlian..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
            />
          </div>

          <div>
            <label htmlFor="candidate-assessment-category" className="sr-only">
              Filter kategori tes
            </label>
            <select
              id="candidate-assessment-category"
              className={inputClasses}
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
            >
              <option value="all">Semua kategori</option>
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </div>
        </div>

        {assessments.length === 0 ? (
          <EmptyState
            title="Belum ada asesmen kompetensi yang diterbitkan"
            description="Tes keterampilan yang sudah diterbitkan oleh Administrator akan muncul di sini."
          />
        ) : filteredAssessments.length === 0 ? (
          <EmptyState
            title="Tidak ada tes yang sesuai pencarian"
            description="Ubah kata kunci pencarian atau pilih kategori lain."
          />
        ) : (
          <ul className="space-y-3">
            {filteredAssessments.map((assessment) => {
              const latest = assessment.latestAttempt;
              const activeCert = assessment.activeCertificate;
              return (
                <li
                  key={assessment.id}
                  className="rounded-[14px] border border-line bg-white p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-foreground">
                          {assessment.category}
                        </span>
                        {assessment.skillTag ? (
                          <span className="rounded-full border border-line px-2.5 py-1 text-xs text-muted">
                            {assessment.skillTag}
                          </span>
                        ) : null}
                        {activeCert ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand-dark">
                            <AwardIcon />
                            Sertifikat {activeCert.certificateNumber}
                          </span>
                        ) : null}
                      </div>

                      <h3 className="mt-2.5 text-base font-bold text-foreground">
                        {assessment.title}
                      </h3>
                      <p className="mt-1 text-sm text-muted">{assessment.description}</p>

                      <p className="mt-2.5 text-xs text-muted tabular-nums">
                        {assessment.questionCount} soal ·{" "}
                        {assessmentDurationLabel(assessment.durationMinutes)} · Skor lulus min.{" "}
                        {assessment.passingScore}
                        {latest && latest.score !== null
                          ? ` · Skor terakhir Anda: ${latest.score}/100 (${latest.passed ? "Lulus" : "Belum Lulus"})`
                          : ""}
                      </p>
                    </div>

                    <Link
                      href={`/assessments/${assessment.id}`}
                      className="inline-flex min-h-11 items-center rounded-[10px] bg-brand px-4 text-sm font-medium text-white transition hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
                    >
                      {latest ? "Kerjakan Ulang" : "Mulai Asesmen"}
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="candidate-results-heading" className="space-y-4">
        <h2 id="candidate-results-heading" className="text-lg font-bold text-foreground">
          Rekap Skor &amp; Sertifikat Saya
        </h2>

        {attempts.length === 0 ? (
          <EmptyState
            title="Belum ada hasil asesmen tercatat"
            description="Setelah Anda menyelesaikan tes keterampilan, skor evaluasi dan sertifikat kelulusan akan tercatat di sini."
          />
        ) : (
          <ul className="space-y-3">
            {attempts.map((attempt) => {
              const evaluatedDate = attempt.evaluatedAt
                ? formatAssessmentDate(attempt.evaluatedAt)
                : null;
              const cert = attempt.certificate;
              return (
                <li
                  key={attempt.id}
                  className="rounded-[14px] border border-line bg-white p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={
                            attempt.passed
                              ? "rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-success"
                              : "rounded-full border border-line bg-slate-100 px-2.5 py-1 text-xs font-medium text-muted"
                          }
                        >
                          {attempt.passed ? "Lulus" : "Belum Lulus"}
                        </span>
                        {cert ? (
                          <span
                            className={
                              cert.status === "active"
                                ? "inline-flex items-center gap-1 rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand-dark"
                                : "rounded-full border border-danger/30 bg-red-50 px-2.5 py-1 text-xs font-medium text-danger"
                            }
                          >
                            {cert.status === "active" ? <AwardIcon /> : null}
                            Sertifikat {certificateStatusLabel(cert.status)}: {cert.certificateNumber}
                          </span>
                        ) : null}
                      </div>

                      <h3 className="text-base font-bold text-foreground">
                        {attempt.assessmentTitle}
                      </h3>
                      <p className="text-xs text-muted tabular-nums">
                        Skor:{" "}
                        <span className="font-semibold text-foreground">
                          {attempt.score ?? 0}/100
                        </span>{" "}
                        ({attempt.earnedPoints}/{attempt.maxPoints} poin) · Batas lulus:{" "}
                        {attempt.passingScoreSnapshot}
                        {evaluatedDate ? ` · dievaluasi ${evaluatedDate}` : ""}
                      </p>

                      {cert?.status === "revoked" && cert.revokedReason ? (
                        <p className="text-xs text-danger">
                          Catatan sertifikat: {cert.revokedReason}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
