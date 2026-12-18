"use client";

import { useMemo, useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField, inputClasses, textareaClasses } from "@/components/ui/form-field";
import { Modal } from "@/components/ui/modal";

import {
  recalculateAssessmentResultsAction,
  updateCertificateStatusAction,
} from "../actions";
import {
  certificateStatusLabel,
  formatAssessmentDate,
  type AssessmentCertificateDTO,
  type AssessmentEvaluationRecapItemDTO,
  type AssessmentSummaryDTO,
} from "../dto";
import {
  CERTIFICATE_REVOKE_REASON_MAX,
  updateCertificateStatusSchema,
} from "../validations";

type RecapFilter = "all" | "passed" | "failed" | "cert_active" | "cert_revoked";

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

export function AssessmentEvaluationRecap({
  assessments,
  recap,
  onUpdated,
}: {
  assessments: AssessmentSummaryDTO[];
  recap: AssessmentEvaluationRecapItemDTO[];
  onUpdated: (message: string) => void;
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [assessmentFilter, setAssessmentFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<RecapFilter>("all");
  const [recalculatingKey, setRecalculatingKey] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const [revokingCert, setRevokingCert] = useState<AssessmentCertificateDTO | null>(null);
  const [revokeReason, setRevokeReason] = useState("");
  const [revokeError, setRevokeError] = useState<string | null>(null);
  const [updatingCertId, setUpdatingCertId] = useState<string | null>(null);

  const stats = useMemo(() => {
    const passed = recap.filter((item) => item.passed).length;
    const activeCertificates = recap.filter(
      (item) => item.certificate?.status === "active",
    ).length;
    return {
      totalAttempts: recap.length,
      passed,
      activeCertificates,
    };
  }, [recap]);

  const filteredRecap = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return recap.filter((item) => {
      if (assessmentFilter !== "all" && item.assessmentId !== assessmentFilter) return false;
      if (statusFilter === "passed" && !item.passed) return false;
      if (statusFilter === "failed" && item.passed) return false;
      if (statusFilter === "cert_active" && item.certificate?.status !== "active") return false;
      if (statusFilter === "cert_revoked" && item.certificate?.status !== "revoked") return false;
      if (q.length === 0) return true;
      return (
        item.candidateName.toLowerCase().includes(q) ||
        item.assessmentTitle.toLowerCase().includes(q) ||
        (item.certificate?.certificateNumber.toLowerCase().includes(q) ?? false)
      );
    });
  }, [recap, searchQuery, assessmentFilter, statusFilter]);

  async function handleRecalculate(assessmentId: string, attemptId?: string) {
    const key = attemptId ?? assessmentId;
    if (recalculatingKey) return;
    setRecalculatingKey(key);
    setLocalError(null);

    const result = await recalculateAssessmentResultsAction(
      assessmentId,
      attemptId ? { attemptId } : {},
    );
    setRecalculatingKey(null);

    if (!result.ok) {
      setLocalError(result.message);
      return;
    }

    onUpdated(result.message);
  }

  async function handleConfirmRevoke() {
    if (!revokingCert || updatingCertId) return;
    setRevokeError(null);

    const parsed = updateCertificateStatusSchema.safeParse({
      status: "revoked",
      reason: revokeReason,
    });
    if (!parsed.success) {
      setRevokeError(parsed.error.issues[0]?.message ?? "Alasan pencabutan belum valid.");
      return;
    }

    setUpdatingCertId(revokingCert.id);
    const result = await updateCertificateStatusAction(revokingCert.id, parsed.data);
    setUpdatingCertId(null);

    if (!result.ok) {
      setRevokeError(result.message);
      return;
    }

    setRevokingCert(null);
    setRevokeReason("");
    onUpdated(result.message);
  }

  async function handleReactivateCertificate(cert: AssessmentCertificateDTO) {
    if (updatingCertId) return;
    setUpdatingCertId(cert.id);
    setLocalError(null);

    const result = await updateCertificateStatusAction(cert.id, {
      status: "active",
      reason: null,
    });
    setUpdatingCertId(null);

    if (!result.ok) {
      setLocalError(result.message);
      return;
    }

    onUpdated(result.message);
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-[14px] border border-line bg-white px-4 py-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Evaluasi Tercatat
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
            {stats.totalAttempts}
          </p>
        </div>
        <div className="rounded-[14px] border border-line bg-white px-4 py-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Lulus Asesmen
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-success">{stats.passed}</p>
        </div>
        <div className="rounded-[14px] border border-line bg-white px-4 py-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Sertifikat Aktif
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-brand">
            {stats.activeCertificates}
          </p>
        </div>
      </div>

      <div className="space-y-3 rounded-[14px] border border-line bg-white p-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_240px]">
          <div className="relative">
            <label htmlFor="recap-search" className="sr-only">
              Cari peserta atau nomor sertifikat
            </label>
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center">
              <SearchIcon />
            </span>
            <input
              id="recap-search"
              type="search"
              className={`${inputClasses} pl-9`}
              placeholder="Cari nama pencari kerja, judul tes, atau nomor sertifikat..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
            />
          </div>

          <div>
            <label htmlFor="recap-assessment-filter" className="sr-only">
              Filter berdasarkan tes kompetensi
            </label>
            <select
              id="recap-assessment-filter"
              className={inputClasses}
              value={assessmentFilter}
              onChange={(event) => setAssessmentFilter(event.target.value)}
            >
              <option value="all">Semua tes kompetensi</option>
              {assessments.map((assessment) => (
                <option key={assessment.id} value={assessment.id}>
                  {assessment.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filter hasil evaluasi"
          >
            {(
              [
                { key: "all", label: "Semua" },
                { key: "passed", label: "Lulus" },
                { key: "failed", label: "Belum Lulus" },
                { key: "cert_active", label: "Sertifikat Aktif" },
                { key: "cert_revoked", label: "Sertifikat Dicabut" },
              ] as const
            ).map((pill) => {
              const active = statusFilter === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setStatusFilter(pill.key)}
                  aria-pressed={active}
                  className={
                    active
                      ? "min-h-11 rounded-full bg-brand px-3.5 text-xs font-semibold text-white"
                      : "min-h-11 rounded-full border border-line bg-white px-3.5 text-xs font-medium text-muted transition hover:border-control-border hover:text-foreground"
                  }
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          {assessmentFilter !== "all" ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={recalculatingKey === assessmentFilter}
              onClick={() => void handleRecalculate(assessmentFilter)}
            >
              Perbarui Semua Skor &amp; Sertifikat Tes Ini
            </Button>
          ) : null}
        </div>
      </div>

      {localError ? <Alert tone="error">{localError}</Alert> : null}

      {recap.length === 0 ? (
        <EmptyState
          title="Belum ada rekap hasil evaluasi pencari kerja"
          description="Setelah pencari kerja menyelesaikan asesmen kompetensi terbit, skor dan sertifikat hasil evaluasi akan tercatat otomatis di sini."
        />
      ) : filteredRecap.length === 0 ? (
        <EmptyState
          title="Tidak ada hasil evaluasi yang sesuai filter"
          description="Ubah kata kunci pencarian atau pilih filter lain untuk melihat catatan hasil asesmen."
        />
      ) : (
        <ul className="space-y-3">
          {filteredRecap.map((item) => {
            const evaluatedDate = item.evaluatedAt
              ? formatAssessmentDate(item.evaluatedAt)
              : null;
            const cert = item.certificate;

            return (
              <li
                key={item.attemptId}
                className="rounded-[14px] border border-line bg-white p-5 transition hover:border-control-border"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={
                          item.passed
                            ? "rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-success"
                            : "rounded-full border border-line bg-slate-100 px-2.5 py-1 text-xs font-medium text-muted"
                        }
                      >
                        {item.passed ? "Lulus" : "Belum Lulus"}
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
                      ) : (
                        <span className="rounded-full border border-line px-2.5 py-1 text-xs text-muted">
                          Belum ada sertifikat
                        </span>
                      )}
                    </div>

                    <div>
                      <h3 className="text-base font-bold text-foreground">
                        {item.candidateName}
                      </h3>
                      <p className="text-sm text-muted">{item.assessmentTitle}</p>
                    </div>

                    <p className="text-xs text-muted tabular-nums">
                      Skor:{" "}
                      <span className="font-semibold text-foreground">
                        {item.score ?? 0}/100
                      </span>{" "}
                      ({item.earnedPoints}/{item.maxPoints} poin) · Batas lulus:{" "}
                      {item.passingScoreSnapshot}
                      {evaluatedDate ? ` · dievaluasi ${evaluatedDate}` : ""}
                    </p>

                    {cert?.status === "revoked" && cert.revokedReason ? (
                      <p className="text-xs text-danger">
                        Alasan pencabutan sertifikat: {cert.revokedReason}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      loading={recalculatingKey === item.attemptId}
                      onClick={() => void handleRecalculate(item.assessmentId, item.attemptId)}
                    >
                      Hitung Ulang Skor &amp; Sertifikat
                    </Button>

                    {cert ? (
                      cert.status === "active" ? (
                        <Button
                          type="button"
                          variant="danger"
                          disabled={updatingCertId === cert.id}
                          onClick={() => {
                            setRevokeReason("");
                            setRevokeError(null);
                            setRevokingCert(cert);
                          }}
                        >
                          Cabut Sertifikat
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="primary"
                          loading={updatingCertId === cert.id}
                          disabled={!item.passed}
                          onClick={() => void handleReactivateCertificate(cert)}
                        >
                          Aktifkan Sertifikat
                        </Button>
                      )
                    ) : null}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Modal
        open={revokingCert !== null}
        title="Cabut sertifikat hasil asesmen?"
        description={
          revokingCert
            ? `Sertifikat ${revokingCert.certificateNumber} (${revokingCert.assessmentTitleSnapshot}) akan ditandai dicabut pada rekap evaluasi.`
            : undefined
        }
        onClose={() => {
          if (updatingCertId) return;
          setRevokingCert(null);
          setRevokeError(null);
        }}
      >
        <div className="space-y-4">
          {revokeError ? <Alert tone="error">{revokeError}</Alert> : null}

          <FormField
            id="revoke-certificate-reason"
            label="Alasan pencabutan"
            required
            hint={`Minimal 3 karakter, maksimal ${CERTIFICATE_REVOKE_REASON_MAX} karakter.`}
          >
            <textarea
              id="revoke-certificate-reason"
              rows={3}
              className={textareaClasses}
              placeholder="Contoh: Ditemukan ketidaksesuaian kunci jawaban pada soal nomor 2."
              value={revokeReason}
              onChange={(event) => setRevokeReason(event.target.value)}
            />
          </FormField>

          <div className="flex flex-wrap justify-end gap-3">
            <Button
              type="button"
              variant="secondary"
              disabled={Boolean(updatingCertId)}
              onClick={() => {
                setRevokingCert(null);
                setRevokeError(null);
              }}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={Boolean(updatingCertId)}
              onClick={() => void handleConfirmRevoke()}
            >
              Cabut Sertifikat
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
