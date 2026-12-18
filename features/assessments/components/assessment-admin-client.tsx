"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { inputClasses } from "@/components/ui/form-field";

import {
  assessmentDurationLabel,
  assessmentStatusLabel,
  formatAssessmentDate,
  type AssessmentStatus,
  type AssessmentSummaryDTO,
} from "../dto";
import { AssessmentCreateForm } from "./assessment-create-form";
import { AssessmentQuestionForm } from "./assessment-question-form";

type StatusFilter = "all" | AssessmentStatus;

function StatusBadge({ status }: { status: AssessmentStatus }) {
  const style =
    status === "published"
      ? "bg-brand-soft text-brand-dark"
      : status === "archived"
        ? "border border-line bg-slate-100 text-muted"
        : "border border-control-border bg-white text-muted";

  return (
    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${style}`}>
      {assessmentStatusLabel(status)}
    </span>
  );
}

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

function CheckIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4 shrink-0 text-success"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

export function AssessmentAdminClient({
  assessments,
}: {
  assessments: AssessmentSummaryDTO[];
}) {
  const router = useRouter();
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [expandedBankId, setExpandedBankId] = useState<string | null>(null);
  const [addingQuestionToId, setAddingQuestionToId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; message: string } | null>(
    null,
  );

  const stats = useMemo(() => {
    const published = assessments.filter((a) => a.status === "published").length;
    const draft = assessments.filter((a) => a.status === "draft").length;
    const totalQuestions = assessments.reduce((sum, a) => sum + a.questionCount, 0);
    return {
      totalAssessments: assessments.length,
      published,
      draft,
      totalQuestions,
    };
  }, [assessments]);

  const filteredAssessments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return assessments.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (q.length === 0) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.skillTag?.toLowerCase().includes(q) ?? false) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [assessments, searchQuery, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-[14px] border border-line bg-white px-4 py-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Kategori & Tes
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
            {stats.totalAssessments}
          </p>
        </div>
        <div className="rounded-[14px] border border-line bg-white px-4 py-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Terbit
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-brand">
            {stats.published}
          </p>
        </div>
        <div className="rounded-[14px] border border-line bg-white px-4 py-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Draf
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
            {stats.draft}
          </p>
        </div>
        <div className="rounded-[14px] border border-line bg-white px-4 py-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Total Bank Soal
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
            {stats.totalQuestions}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-line bg-white p-4">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <label htmlFor="assessment-search" className="sr-only">
              Cari kategori tes atau bank soal
            </label>
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center">
              <SearchIcon />
            </span>
            <input
              id="assessment-search"
              type="search"
              className={`${inputClasses} pl-9`}
              placeholder="Cari judul tes, kategori, atau keahlian..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter status">
            {(
              [
                { key: "all", label: "Semua" },
                { key: "published", label: "Terbit" },
                { key: "draft", label: "Draf" },
                { key: "archived", label: "Arsip" },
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
        </div>

        <Button
          type="button"
          onClick={() => {
            setShowCreateForm((open) => !open);
            setFeedback(null);
          }}
          aria-expanded={showCreateForm}
        >
          {showCreateForm ? "Tutup formulir" : "Buat Kategori & Bank Soal"}
        </Button>
      </div>

      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

      {showCreateForm ? (
        <section
          aria-labelledby="assessment-create-title"
          className="rounded-[14px] border border-line bg-white p-5 sm:p-6"
        >
          <h2 id="assessment-create-title" className="text-lg font-semibold text-foreground">
            Kategori Tes Kompetensi & Bank Soal Baru
          </h2>
          <p className="mt-1 mb-5 text-sm text-muted">
            Susun kategori tes baru beserta butir soal standarnya. Tes berstatus Terbit wajib
            memiliki minimal 1 soal valid dengan satu kunci jawaban.
          </p>
          <AssessmentCreateForm
            onSuccess={(message) => {
              setShowCreateForm(false);
              setFeedback({ tone: "success", message });
              router.refresh();
            }}
            onCancel={() => setShowCreateForm(false)}
          />
        </section>
      ) : null}

      {assessments.length === 0 ? (
        <EmptyState
          title="Belum ada kategori tes atau bank soal"
          description="Buat kategori tes kompetensi dan daftar bank soal standar pertama Anda menggunakan tombol Buat Kategori & Bank Soal."
        />
      ) : filteredAssessments.length === 0 ? (
        <EmptyState
          title="Tidak ada tes yang sesuai filter"
          description="Ubah kata kunci pencarian atau pilih filter status lain untuk melihat daftar bank soal."
        />
      ) : (
        <ul className="space-y-3">
          {filteredAssessments.map((assessment) => {
            const date = formatAssessmentDate(assessment.createdAt);
            const isBankOpen = expandedBankId === assessment.id;
            const isAddingQuestion = addingQuestionToId === assessment.id;

            return (
              <li
                key={assessment.id}
                className="rounded-[14px] border border-line bg-white p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={assessment.status} />
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-foreground">
                        {assessment.category}
                      </span>
                      {assessment.skillTag ? (
                        <span className="rounded-full border border-line px-2.5 py-1 text-xs text-muted">
                          {assessment.skillTag}
                        </span>
                      ) : null}
                    </div>

                    <h2 className="mt-2.5 text-base font-bold text-foreground">
                      {assessment.title}
                    </h2>
                    <p className="mt-1 text-sm text-muted">{assessment.description}</p>

                    <p className="mt-2.5 text-xs text-muted tabular-nums">
                      {assessment.questionCount} soal ·{" "}
                      {assessmentDurationLabel(assessment.durationMinutes)} · Skor lulus min.{" "}
                      {assessment.passingScore}
                      {date ? ` · dibuat ${date}` : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() =>
                        setExpandedBankId((current) =>
                          current === assessment.id ? null : assessment.id,
                        )
                      }
                      aria-expanded={isBankOpen}
                    >
                      {isBankOpen
                        ? "Tutup bank soal"
                        : `Lihat bank soal (${assessment.questionCount})`}
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      onClick={() => {
                        setAddingQuestionToId((current) =>
                          current === assessment.id ? null : assessment.id,
                        );
                        setFeedback(null);
                      }}
                      aria-expanded={isAddingQuestion}
                    >
                      {isAddingQuestion ? "Tutup form soal" : "Tambah soal"}
                    </Button>
                  </div>
                </div>

                {isAddingQuestion ? (
                  <section
                    aria-label={`Tambah soal untuk ${assessment.title}`}
                    className="mt-5 border-t border-line pt-5"
                  >
                    <h3 className="mb-3 text-sm font-semibold text-foreground">
                      Tambah Butir Soal Baru ke &ldquo;{assessment.title}&rdquo;
                    </h3>
                    <AssessmentQuestionForm
                      assessmentId={assessment.id}
                      onSuccess={(message) => {
                        setAddingQuestionToId(null);
                        setExpandedBankId(assessment.id);
                        setFeedback({ tone: "success", message });
                        router.refresh();
                      }}
                      onCancel={() => setAddingQuestionToId(null)}
                    />
                  </section>
                ) : null}

                {isBankOpen ? (
                  <section
                    aria-label={`Daftar soal ${assessment.title}`}
                    className="mt-5 border-t border-line pt-4"
                  >
                    {assessment.questions.length === 0 ? (
                      <p className="text-sm text-muted">
                        Bank soal untuk kategori ini masih kosong. Klik Tambah soal untuk mulai
                        mengisi pertanyaan.
                      </p>
                    ) : (
                      <ol className="space-y-3">
                        {assessment.questions.map((question, qIndex) => (
                          <li
                            key={question.id}
                            className="rounded-[12px] border border-line bg-slate-50/70 p-4"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <p className="text-sm font-semibold text-foreground">
                                {qIndex + 1}. {question.prompt}
                              </p>
                              <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-muted tabular-nums">
                                {question.points} poin
                              </span>
                            </div>

                            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                              {question.options.map((option, oIndex) => {
                                const letter = String.fromCharCode(65 + oIndex);
                                return (
                                  <li
                                    key={option.id}
                                    className={`flex items-center gap-2 rounded-[10px] border px-3 py-2 text-xs ${
                                      option.isCorrect
                                        ? "border-success/40 bg-white font-medium text-foreground"
                                        : "border-line bg-white text-muted"
                                    }`}
                                  >
                                    {option.isCorrect ? (
                                      <CheckIcon />
                                    ) : (
                                      <span className="w-4 shrink-0 text-center font-semibold text-muted">
                                        {letter}.
                                      </span>
                                    )}
                                    <span className="min-w-0 flex-1">{option.label}</span>
                                    {option.isCorrect ? (
                                      <span className="shrink-0 text-[11px] font-semibold text-success">
                                        Kunci
                                      </span>
                                    ) : null}
                                  </li>
                                );
                              })}
                            </ul>

                            {question.explanation ? (
                              <p className="mt-2.5 text-xs text-muted">
                                <span className="font-semibold text-foreground">Pembahasan:</span>{" "}
                                {question.explanation}
                              </p>
                            ) : null}
                          </li>
                        ))}
                      </ol>
                    )}
                  </section>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
