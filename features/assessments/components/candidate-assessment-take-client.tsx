"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

import { submitAssessmentAttemptAction } from "../actions";
import {
  assessmentDurationLabel,
  certificateStatusLabel,
  type CandidateAssessmentDetailDTO,
  type CandidateAttemptSummaryDTO,
} from "../dto";
import { submitAssessmentAttemptSchema } from "../validations";

export function CandidateAssessmentTakeClient({
  assessment,
}: {
  assessment: CandidateAssessmentDetailDTO;
}) {
  const router = useRouter();
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [submittedAttempt, setSubmittedAttempt] = useState<CandidateAttemptSummaryDTO | null>(
    null,
  );

  const answeredCount = assessment.questions.filter((q) => Boolean(selectedOptions[q.id])).length;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setFeedback(null);

    const payload = {
      answers: assessment.questions.map((question) => ({
        questionId: question.id,
        selectedOptionId: selectedOptions[question.id] ?? null,
      })),
    };

    const allUnanswered = payload.answers.every((item) => item.selectedOptionId === null);
    if (allUnanswered) {
      setFeedback("Pilih minimal satu jawaban sebelum mengirim hasil asesmen.");
      return;
    }

    const parsed = submitAssessmentAttemptSchema.safeParse(payload);
    if (!parsed.success) {
      setFeedback(parsed.error.issues[0]?.message ?? "Periksa kembali jawaban Anda.");
      return;
    }

    setPending(true);
    const result = await submitAssessmentAttemptAction(assessment.id, parsed.data);
    setPending(false);

    if (!result.ok || !result.attempt) {
      setFeedback(result.message);
      return;
    }

    setSubmittedAttempt(result.attempt);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <section className="rounded-[14px] border border-line bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-foreground">
            {assessment.category}
          </span>
          {assessment.skillTag ? (
            <span className="rounded-full border border-line px-2.5 py-1 text-xs text-muted">
              {assessment.skillTag}
            </span>
          ) : null}
        </div>
        <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-foreground">
          {assessment.title}
        </h1>
        <p className="mt-2 text-sm text-muted">{assessment.description}</p>
        <p className="mt-3 text-xs text-muted tabular-nums">
          {assessment.questionCount} soal ·{" "}
          {assessmentDurationLabel(assessment.durationMinutes)} · Skor lulus min.{" "}
          {assessment.passingScore}
        </p>
      </section>

      {submittedAttempt ? (
        <section
          aria-live="polite"
          className="space-y-4 rounded-[14px] border border-line bg-white p-5 sm:p-6"
        >
          <Alert tone={submittedAttempt.passed ? "success" : "info"}>
            {submittedAttempt.passed
              ? `Selamat! Anda dinyatakan lulus dengan skor ${submittedAttempt.score ?? 0}/100.`
              : `Asesmen telah tercatat dengan skor ${submittedAttempt.score ?? 0}/100 (batas lulus ${submittedAttempt.passingScoreSnapshot}).`}
          </Alert>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-[12px] border border-line bg-slate-50/70 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                Skor Akhir
              </p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
                {submittedAttempt.score ?? 0}/100
              </p>
            </div>
            <div className="rounded-[12px] border border-line bg-slate-50/70 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                Perolehan Poin
              </p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
                {submittedAttempt.earnedPoints}/{submittedAttempt.maxPoints}
              </p>
            </div>
            <div className="rounded-[12px] border border-line bg-slate-50/70 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                Sertifikat
              </p>
              <p className="mt-1 text-sm font-semibold text-brand-dark">
                {submittedAttempt.certificate
                  ? `${certificateStatusLabel(submittedAttempt.certificate.status)} (${submittedAttempt.certificate.certificateNumber})`
                  : "Belum memenuhi batas lulus"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap justify-between gap-3 pt-2">
            <Link
              href="/assessments"
              className="inline-flex min-h-11 items-center rounded-[10px] border border-control-border bg-white px-4 text-sm font-medium text-foreground transition hover:bg-brand-soft"
            >
              Kembali ke Daftar Asesmen
            </Link>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setSubmittedAttempt(null);
                setSelectedOptions({});
                setFeedback(null);
              }}
            >
              Kerjakan Ulang
            </Button>
          </div>
        </section>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {feedback ? <Alert tone="error">{feedback}</Alert> : null}

          <ol className="space-y-4">
            {assessment.questions.map((question, qIndex) => (
              <li
                key={question.id}
                className="rounded-[14px] border border-line bg-white p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h2 className="text-sm font-semibold text-foreground">
                    {qIndex + 1}. {question.prompt}
                  </h2>
                  <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-muted tabular-nums">
                    {question.points} poin
                  </span>
                </div>

                <fieldset className="mt-3 space-y-2">
                  <legend className="sr-only">Pilihan jawaban soal {qIndex + 1}</legend>
                  {question.options.map((option, oIndex) => {
                    const letter = String.fromCharCode(65 + oIndex);
                    const checked = selectedOptions[question.id] === option.id;
                    return (
                      <label
                        key={option.id}
                        className={`flex min-h-11 items-center gap-3 rounded-[10px] border px-3.5 py-2.5 text-sm transition ${
                          checked
                            ? "border-brand bg-brand-soft font-medium text-brand-dark"
                            : "border-line bg-white text-foreground hover:border-control-border"
                        }`}
                      >
                        <input
                          type="radio"
                          name={`question-${question.id}`}
                          value={option.id}
                          checked={checked}
                          onChange={() =>
                            setSelectedOptions((prev) => ({
                              ...prev,
                              [question.id]: option.id,
                            }))
                          }
                          className="h-4 w-4 accent-brand"
                        />
                        <span className="font-semibold text-muted">{letter}.</span>
                        <span className="min-w-0 flex-1">{option.label}</span>
                      </label>
                    );
                  })}
                </fieldset>
              </li>
            ))}
          </ol>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-line bg-white p-4">
            <p className="text-xs text-muted tabular-nums">
              Terjawab {answeredCount} dari {assessment.questionCount} soal
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/assessments"
                className="inline-flex min-h-11 items-center rounded-[10px] border border-control-border bg-white px-4 text-sm font-medium text-foreground transition hover:bg-brand-soft"
              >
                Batal
              </Link>
              <Button type="submit" loading={pending}>
                {pending ? "Memproses skor..." : "Kirim Jawaban Asesmen"}
              </Button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
