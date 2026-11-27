"use client";

import { useMemo, useState } from "react";
import ApplicantCard from "@/components/features/recruiter/applicant-card";
import MatchScore from "@/components/features/recruiter/match-score";
import { applicationStatusLabel } from "@/lib/services/application-dto";
import type {
  BlindApplicantProfile,
  JobScreeningInfo,
} from "@/lib/services/blind-profile";
import type { ApplicationStatus } from "@/types/database";

interface BlindScreeningViewProps {
  job: JobScreeningInfo;
  initialApplicants: BlindApplicantProfile[];
}

type SortOption = "score-desc" | "score-asc" | "newest";
type StatusFilter = "all" | ApplicationStatus;
type Notice = { tone: "success" | "error"; message: string };

const STATUS_BADGE: Record<ApplicationStatus, string> = {
  submitted: "bg-neutral-100 text-neutral-700 border-neutral-200",
  under_review: "bg-amber-50 text-amber-800 border-amber-200",
  shortlisted: "bg-sky-50 text-sky-800 border-sky-200",
  screening: "bg-amber-50 text-amber-800 border-amber-200",
  interview: "bg-emerald-50 text-emerald-800 border-emerald-200",
  assessment: "bg-indigo-50 text-indigo-800 border-indigo-200",
  accepted: "bg-emerald-50 text-emerald-800 border-emerald-200",
  rejected: "bg-neutral-100 text-neutral-600 border-neutral-200",
  withdrawn: "bg-neutral-100 text-neutral-500 border-neutral-200",
  cancelled: "bg-neutral-100 text-neutral-500 border-neutral-200",
};

// The label comes from the same map the API uses, so a status never renders as
// an invented word.
function getStatusBadge(status: ApplicationStatus) {
  return {
    label: applicationStatusLabel(status),
    className: STATUS_BADGE[status] ?? STATUS_BADGE.submitted,
  };
}

export default function BlindScreeningView({
  job,
  initialApplicants,
}: BlindScreeningViewProps) {
  const [applicants, setApplicants] = useState<BlindApplicantProfile[]>(initialApplicants);
  const [selectedApplicant, setSelectedApplicant] = useState<BlindApplicantProfile | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sortBy, setSortBy] = useState<SortOption>("score-desc");
  const [searchSkill, setSearchSkill] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);

  // Persists the decision before announcing it. A failed request leaves the row
  // untouched and shows the server's reason.
  async function handleUpdateStatus(
    applicantId: string,
    newStatus: ApplicationStatus,
  ): Promise<boolean> {
    const target = applicants.find((a) => a.id === applicantId);
    const code = target?.candidateCode ?? "Kandidat";

    setPendingId(applicantId);
    setNotice(null);

    try {
      const response = await fetch(`/api/applications/${applicantId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      const result = await response.json().catch(() => null);

      if (!response.ok) {
        setNotice({
          tone: "error",
          message:
            response.status === 401
              ? "Sesi Anda sudah berakhir. Muat ulang halaman lalu masuk kembali."
              : response.status === 403
                ? "Anda tidak berwenang mengubah status kandidat ini."
                : result?.error?.message ?? "Status kandidat gagal diperbarui.",
        });
        return false;
      }

      const appliedStatus: ApplicationStatus = result?.data?.newStatus ?? newStatus;

      setApplicants((prev) =>
        prev.map((app) =>
          app.id === applicantId ? { ...app, status: appliedStatus } : app,
        ),
      );

      setNotice({
        tone: "success",
        message:
          result?.data?.message ??
          `${code} kini berstatus "${applicationStatusLabel(appliedStatus)}".`,
      });
      return true;
    } catch {
      setNotice({
        tone: "error",
        message: "Tidak dapat menghubungi server. Status kandidat belum tersimpan.",
      });
      return false;
    } finally {
      setPendingId(null);
    }
  }

  // Filter and sort applicants
  const filteredApplicants = useMemo(() => {
    return applicants
      .filter((app) => {
        if (statusFilter !== "all" && app.status !== statusFilter) {
          return false;
        }
        if (searchSkill.trim()) {
          const query = searchSkill.trim().toLowerCase();
          const hasSkill = app.skills.some((s) =>
            s.name.toLowerCase().includes(query),
          );
          if (!hasSkill) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "score-desc") {
          return (b.matchScore ?? -1) - (a.matchScore ?? -1);
        }
        if (sortBy === "score-asc") {
          return (a.matchScore ?? 999) - (b.matchScore ?? 999);
        }
        if (sortBy === "newest") {
          return new Date(b.appliedAt).getTime() - new Date(a.appliedAt).getTime();
        }
        return 0;
      });
  }, [applicants, statusFilter, sortBy, searchSkill]);

  return (
    <div className="space-y-6">
      {/* Action notice: success only after the server confirmed the change */}
      {notice && (
        <div
          role={notice.tone === "error" ? "alert" : "status"}
          aria-live="polite"
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm font-medium shadow-sm ${
            notice.tone === "error"
              ? "border-red-200 bg-red-50 text-red-800"
              : "border-brand/30 bg-brand-soft text-brand-dark"
          }`}
        >
          <span>{notice.message}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs underline underline-offset-2 hover:no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Filter and Controls Toolbar */}
      <div className="rounded-xl border border-neutral-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          {/* Skill Search */}
          <div className="flex-1 max-w-md">
            <label htmlFor="skill-search" className="block text-xs font-semibold uppercase text-neutral-600 mb-1">
              Cari Berdasarkan Keterampilan
            </label>
            <input
              id="skill-search"
              type="text"
              value={searchSkill}
              onChange={(e) => setSearchSkill(e.target.value)}
              placeholder="Contoh: React, TypeScript, Vitest..."
              className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm text-neutral-800 placeholder-neutral-400 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
            />
          </div>

          {/* Status Filter */}
          <div>
            <label htmlFor="status-filter" className="block text-xs font-semibold uppercase text-neutral-600 mb-1">
              Status Lamaran
            </label>
            <select
              id="status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-800 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
            >
              <option value="all">Semua Status ({applicants.length})</option>
              {[...new Set(applicants.map((applicant) => applicant.status))].map((status) => (
                <option key={status} value={status}>
                  {applicationStatusLabel(status)} (
                  {applicants.filter((applicant) => applicant.status === status).length})
                </option>
              ))}
            </select>
          </div>

          {/* Sort By */}
          <div>
            <label htmlFor="sort-by" className="block text-xs font-semibold uppercase text-neutral-600 mb-1">
              Urutkan
            </label>
            <select
              id="sort-by"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-800 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
            >
              <option value="score-desc">Skor Tertinggi ke Terendah</option>
              <option value="score-asc">Skor Terendah ke Tertinggi</option>
              <option value="newest">Lamaran Terbaru</option>
            </select>
          </div>
        </div>

        {/* Quick Requirement Skills Tags */}
        {job.requiredSkills.length > 0 && (
          <div className="pt-2 border-t border-neutral-100 flex flex-wrap items-center gap-2">
            <span className="text-xs text-neutral-500 font-medium">
              Keterampilan Dibutuhkan Lowongan:
            </span>
            {job.requiredSkills.map((req) => (
              <button
                key={req.skillName}
                type="button"
                onClick={() => setSearchSkill(req.skillName)}
                className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${
                  searchSkill.toLowerCase() === req.skillName.toLowerCase()
                    ? "bg-brand text-white border-brand font-semibold"
                    : "bg-neutral-50 text-neutral-700 border-neutral-200 hover:bg-brand-soft hover:text-brand-dark"
                }`}
              >
                {req.skillName} {req.weight ? `(Bobot: ${req.weight})` : ""}
              </button>
            ))}
            {searchSkill && (
              <button
                type="button"
                onClick={() => setSearchSkill("")}
                className="text-xs text-brand hover:underline font-medium ml-2"
              >
                Reset filter keterampilan
              </button>
            )}
          </div>
        )}
      </div>

      {/* Applicants List */}
      <div className="space-y-4">
        {applicants.length === 0 ? (
          <div className="rounded-xl border border-neutral-200 bg-white p-10 text-center">
            <h3 className="text-base font-semibold text-neutral-900">Belum ada lamaran</h3>
            <p className="mx-auto mt-1 max-w-md text-sm text-neutral-500">
              Belum ada pencari kerja yang melamar lowongan ini. Daftar akan terisi
              setelah lamaran masuk.
            </p>
          </div>
        ) : filteredApplicants.length === 0 ? (
          <div className="rounded-xl border border-neutral-200 bg-white p-10 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-neutral-100 text-neutral-500">
              <svg
                className="h-6 w-6"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth="1.5"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z"
                />
              </svg>
            </div>
            <h3 className="mt-4 text-base font-semibold text-neutral-900">
              Tidak ada pelamar yang sesuai
            </h3>
            <p className="mt-1 text-sm text-neutral-500 max-w-md mx-auto">
              Tidak ditemukan kandidat dengan kriteria filter yang dipilih. Coba atur ulang filter pencarian keterampilan atau status.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchSkill("");
                setStatusFilter("all");
              }}
              className="mt-4 rounded-lg border border-neutral-300 bg-white px-4 py-2 text-xs font-semibold text-neutral-700 transition hover:bg-neutral-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              Reset filter
            </button>
          </div>
        ) : (
          filteredApplicants.map((applicant) => {
            const statusInfo = getStatusBadge(applicant.status);
            const isPending = pendingId === applicant.id;
            const isTerminal =
              applicant.status === "withdrawn" || applicant.status === "cancelled";
            return (
              <ApplicantCard key={applicant.id}>
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  {/* Left Column: Masked Identity & Skills */}
                  <div className="flex-1 space-y-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      {/* Masked Alias Badge */}
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-neutral-100 text-neutral-900 font-mono font-semibold text-sm border border-neutral-300">
                        <svg
                          className="h-4 w-4 text-brand"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth="2"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z"
                          />
                        </svg>
                        {applicant.candidateCode}
                      </span>

                      {/* Status Badge */}
                      <span
                        className={`text-xs px-2.5 py-0.5 rounded-full font-medium border ${statusInfo.className}`}
                      >
                        {statusInfo.label}
                      </span>

                      {/* Blind mode label: states what the recruiter sees */}
                      <span className="text-xs text-neutral-500 bg-neutral-50 px-2 py-0.5 rounded border border-neutral-200">
                        Identitas tersamar
                      </span>
                    </div>

                    {/* Qualifications Summary (from the applicant's own bio) */}
                    <p className="text-sm text-neutral-700 leading-relaxed">
                      {applicant.experienceSummary ?? (
                        <span className="text-neutral-500">
                          Pelamar belum mengisi ringkasan profil.
                        </span>
                      )}
                    </p>

                    {/* Metadata details */}
                    <div className="flex flex-wrap items-center gap-y-1 gap-x-4 text-xs text-neutral-500">
                      <span>
                        Pendidikan:{" "}
                        <strong className={applicant.educationLevel ? "" : "font-normal italic"}>
                          {applicant.educationLevel ?? "Belum diisi"}
                        </strong>
                      </span>
                      <span aria-hidden="true">•</span>
                      <span>
                        Pengalaman:{" "}
                        <strong
                          className={applicant.experienceYears !== null ? "" : "font-normal italic"}
                        >
                          {applicant.experienceYears !== null
                            ? `${applicant.experienceYears} tahun`
                            : "Belum diisi"}
                        </strong>
                      </span>
                      <span aria-hidden="true">•</span>
                      <span>
                        Melamar pada:{" "}
                        {new Date(applicant.appliedAt).toLocaleDateString("id-ID", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </span>
                    </div>

                    {/* Candidate Skills Breakdown */}
                    <div className="pt-1">
                      <p className="text-xs font-semibold text-neutral-600 mb-1.5">
                        Keterampilan Pelamar:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {applicant.skills.map((skill) => (
                          <span
                            key={skill.name}
                            className={`text-xs px-2.5 py-0.5 rounded-md border font-medium ${
                              skill.isMatched
                                ? "bg-brand-soft text-brand-dark border-brand/30"
                                : "bg-neutral-50 text-neutral-600 border-neutral-200"
                            }`}
                          >
                            {skill.isMatched && (
                              <span className="mr-1 text-brand font-bold">✓</span>
                            )}
                            {skill.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Match Score & Screening Actions */}
                  <div className="flex flex-col items-start md:items-end justify-between self-stretch md:min-w-[200px] border-t md:border-t-0 md:border-l border-neutral-100 pt-3 md:pt-0 md:pl-5 space-y-4">
                    <div>
                      <p className="text-xs uppercase tracking-wide text-neutral-500 font-semibold mb-1">
                        Kesesuaian Kebutuhan
                      </p>
                      <MatchScore displayValue={applicant.matchScoreDisplay} />
                    </div>

                    <div className="flex flex-wrap md:flex-col gap-2 w-full">
                      <button
                        type="button"
                        onClick={() => setSelectedApplicant(applicant)}
                        className="flex-1 md:w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 hover:border-neutral-400 transition cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                      >
                        Lihat Berkas Tersamar
                      </button>

                      {!isTerminal && applicant.status !== "interview" && (
                        <button
                          type="button"
                          onClick={() => handleUpdateStatus(applicant.id, "interview")}
                          disabled={isPending}
                          aria-busy={isPending}
                          className="flex-1 md:w-full rounded-lg bg-brand px-3 py-2 text-xs font-semibold text-white hover:bg-brand-hover transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                        >
                          {isPending ? "Menyimpan..." : "Loloskan ke Wawancara"}
                        </button>
                      )}

                      {!isTerminal && applicant.status !== "rejected" && (
                        <button
                          type="button"
                          onClick={() => handleUpdateStatus(applicant.id, "rejected")}
                          disabled={isPending}
                          aria-busy={isPending}
                          className="flex-1 md:w-full rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-50 hover:text-red-700 transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                        >
                          {isPending ? "Menyimpan..." : "Tolak"}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </ApplicantCard>
            );
          })
        )}
      </div>

      {/* Modal: Full Blind Profile Detail */}
      {selectedApplicant && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-candidate-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="relative w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-neutral-200 pb-4">
              <div className="flex items-center gap-3">
                <span className="font-mono text-lg font-bold text-neutral-900 bg-neutral-100 px-3 py-1 rounded-md border border-neutral-300">
                  {selectedApplicant.candidateCode}
                </span>
                <span className="text-xs px-2.5 py-1 rounded-full font-medium bg-brand-soft text-brand-dark border border-brand/20">
                  Blind Profile Mode
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedApplicant(null)}
                className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
                aria-label="Tutup jendela"
              >
                ✕
              </button>
            </div>

            {/* Privacy Shield Notice */}
            <div className="mt-4 rounded-xl border border-brand/20 bg-brand-soft p-4 text-xs text-neutral-700">
              <p className="font-semibold text-brand-dark mb-1">
                Data yang Disembunyikan
              </p>
              <p>
                Kolom identitas (nama, email, telepon, foto, jenis kelamin, alamat)
                tidak pernah diminta dari database pada tampilan screening ini. Satu-satunya
                data profil yang dibaca adalah bio yang ditulis pelamar. Pada daftar lamaran,
                nama kandidat baru ditampilkan setelah status mencapai tahap wawancara
                (aturan sementara, menunggu keputusan OPEN-001).
              </p>
            </div>

            {/* Score and Stats */}
            <div className="mt-5 grid grid-cols-2 md:grid-cols-3 gap-3">
              <div className="rounded-xl border border-neutral-200 p-3 bg-neutral-50">
                <p className="text-xs text-neutral-500 font-medium">Skor Kecocokan</p>
                <p className="mt-1 text-xl font-bold text-brand">
                  {selectedApplicant.matchScoreDisplay ?? "Belum dihitung"}
                </p>
              </div>
              <div className="rounded-xl border border-neutral-200 p-3 bg-neutral-50">
                <p className="text-xs text-neutral-500 font-medium">Pengalaman Kerja</p>
                <p className="mt-1 text-base font-semibold text-neutral-800">
                  {selectedApplicant.experienceYears !== null
                    ? `${selectedApplicant.experienceYears} Tahun`
                    : "Belum diisi"}
                </p>
              </div>
              <div className="rounded-xl border border-neutral-200 p-3 bg-neutral-50 col-span-2 md:col-span-1">
                <p className="text-xs text-neutral-500 font-medium">Pendidikan</p>
                <p className="mt-1 text-sm font-semibold text-neutral-800">
                  {selectedApplicant.educationLevel ?? "Belum diisi"}
                </p>
              </div>
            </div>

            {/* Ringkasan */}
            <div className="mt-5">
              <h4 className="text-sm font-bold text-neutral-900 mb-2">
                Ringkasan Kompetensi
              </h4>
              <p className="text-sm text-neutral-700 leading-relaxed bg-neutral-50 p-3.5 rounded-xl border border-neutral-200">
                {selectedApplicant.experienceSummary}
              </p>
            </div>

            {/* Matched Skills */}
            <div className="mt-5">
              <h4 className="text-sm font-bold text-neutral-900 mb-2">
                Keterampilan & Kesesuaian Kualifikasi
              </h4>
              <div className="flex flex-wrap gap-2">
                {selectedApplicant.skills.map((s) => (
                  <span
                    key={s.name}
                    className={`text-xs px-3 py-1 rounded-md border font-medium ${
                      s.isMatched
                        ? "bg-brand-soft text-brand-dark border-brand/40 font-semibold"
                        : "bg-neutral-100 text-neutral-700 border-neutral-200"
                    }`}
                  >
                    {s.isMatched ? "✓ Sesuai: " : ""}
                    {s.name}
                  </span>
                ))}
              </div>
            </div>

            {/* Portofolio Anonim */}
            {selectedApplicant.portfolio.length > 0 && (
              <div className="mt-5">
                <h4 className="text-sm font-bold text-neutral-900 mb-2">
                  Portofolio & Proyek Teknis (Tersamar)
                </h4>
                <div className="space-y-3">
                  {selectedApplicant.portfolio.map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-neutral-200 p-3.5 bg-neutral-50"
                    >
                      <h5 className="text-sm font-semibold text-neutral-900">
                        {item.title}
                      </h5>
                      <p className="mt-1 text-xs text-neutral-600 leading-relaxed">
                        {item.description}
                      </p>
                      {item.techStack.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {item.techStack.map((tech) => (
                            <span
                              key={tech}
                              className="text-[11px] bg-white border border-neutral-200 px-2 py-0.5 rounded text-neutral-600 font-mono"
                            >
                              {tech}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Modal Actions */}
            <div className="mt-6 flex items-center justify-end gap-3 border-t border-neutral-200 pt-4">
              <button
                type="button"
                onClick={() => setSelectedApplicant(null)}
                className="rounded-lg border border-neutral-300 bg-white px-4 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
              >
                Tutup
              </button>
              {selectedApplicant.status !== "interview" &&
                selectedApplicant.status !== "withdrawn" &&
                selectedApplicant.status !== "cancelled" && (
                <button
                  type="button"
                  disabled={pendingId === selectedApplicant.id}
                  aria-busy={pendingId === selectedApplicant.id}
                  onClick={async () => {
                    const ok = await handleUpdateStatus(selectedApplicant.id, "interview");
                    if (ok) setSelectedApplicant(null);
                  }}
                  className="rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-hover cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  {pendingId === selectedApplicant.id
                    ? "Menyimpan..."
                    : "Loloskan ke Wawancara"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
