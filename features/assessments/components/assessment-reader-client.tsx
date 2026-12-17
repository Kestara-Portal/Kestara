"use client";

import { useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

import { assessmentDurationLabel, type CandidateAssessmentDetailDTO } from "../dto";

export function AssessmentReaderClient({
  assessment,
}: {
  assessment: CandidateAssessmentDetailDTO;
}) {
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, string>>({});
  const [activeIndex, setActiveIndex] = useState(0);
  const [viewMode, setViewMode] = useState<"step" | "all">("step");

  const questions = assessment.questions;
  const totalQuestions = questions.length;
  const answeredCount = questions.filter((q) => Boolean(selectedAnswers[q.id])).length;
  const activeQuestion = questions[activeIndex];

  function selectOption(questionId: string, optionId: string) {
    setSelectedAnswers((prev) => ({
      ...prev,
      [questionId]: optionId,
    }));
  }

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="assessment-instructions-heading"
        className="rounded-[14px] border border-line bg-white p-5 sm:p-6"
      >
        <h2
          id="assessment-instructions-heading"
          className="text-sm font-semibold uppercase tracking-wider text-muted"
        >
          Instruksi Pengerjaan
        </h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <div className="rounded-[10px] border border-line bg-slate-50/70 px-3.5 py-2.5">
            <p className="text-xs text-muted">Jumlah pertanyaan</p>
            <p className="mt-0.5 text-base font-bold tabular-nums text-foreground">
              {totalQuestions} soal
            </p>
          </div>
          <div className="rounded-[10px] border border-line bg-slate-50/70 px-3.5 py-2.5">
            <p className="text-xs text-muted">Perkiraan waktu</p>
            <p className="mt-0.5 text-base font-bold text-foreground">
              {assessmentDurationLabel(assessment.durationMinutes)}
            </p>
          </div>
          <div className="rounded-[10px] border border-line bg-slate-50/70 px-3.5 py-2.5">
            <p className="text-xs text-muted">Standar kelulusan</p>
            <p className="mt-0.5 text-base font-bold tabular-nums text-foreground">
              Skor min. {assessment.passingScore}
            </p>
          </div>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Baca setiap pertanyaan dan seluruh pilihan jawaban dengan saksama sebelum memilih satu
          opsi yang paling tepat sesuai panduan asesmen.
        </p>
      </section>

      <Alert tone="info">
        Pilihan jawaban yang Anda tandai di halaman ini tersimpan sebagai catatan kerja lokal selama
        membaca soal. Pengiriman dan penilaian hasil asesmen diproses pada tahap berikutnya.
      </Alert>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-line bg-white px-4 py-3">
        <p className="text-sm text-muted tabular-nums">
          <span className="font-semibold text-foreground">{answeredCount}</span> dari{" "}
          {totalQuestions} soal telah ditandai
        </p>

        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Mode tampilan soal">
          <Button
            type="button"
            size="sm"
            variant={viewMode === "step" ? "primary" : "secondary"}
            onClick={() => setViewMode("step")}
          >
            Satu per satu
          </Button>
          <Button
            type="button"
            size="sm"
            variant={viewMode === "all" ? "primary" : "secondary"}
            onClick={() => setViewMode("all")}
          >
            Tampilkan semua ({totalQuestions})
          </Button>
        </div>
      </div>

      {viewMode === "step" && activeQuestion ? (
        <div className="space-y-4">
          <nav
            aria-label="Navigasi nomor soal"
            className="flex flex-wrap gap-2 rounded-[14px] border border-line bg-white p-4"
          >
            {questions.map((question, idx) => {
              const isCurrent = idx === activeIndex;
              const isMarked = Boolean(selectedAnswers[question.id]);
              return (
                <button
                  key={question.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-current={isCurrent ? "step" : undefined}
                  className={
                    isCurrent
                      ? "inline-flex min-h-11 min-w-11 items-center justify-center rounded-[10px] bg-brand px-3 text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
                      : isMarked
                        ? "inline-flex min-h-11 min-w-11 items-center justify-center rounded-[10px] border border-brand bg-brand-soft px-3 text-sm font-semibold text-brand-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
                        : "inline-flex min-h-11 min-w-11 items-center justify-center rounded-[10px] border border-line bg-white px-3 text-sm font-medium text-foreground hover:border-control-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
                  }
                >
                  {idx + 1}
                </button>
              );
            })}
          </nav>

          <QuestionCard
            index={activeIndex}
            total={totalQuestions}
            question={activeQuestion}
            selectedOptionId={selectedAnswers[activeQuestion.id]}
            onSelect={(optionId) => selectOption(activeQuestion.id, optionId)}
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button
              type="button"
              variant="secondary"
              disabled={activeIndex === 0}
              onClick={() => setActiveIndex((prev) => Math.max(0, prev - 1))}
            >
              Soal sebelumnya
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={activeIndex >= totalQuestions - 1}
              onClick={() => setActiveIndex((prev) => Math.min(totalQuestions - 1, prev + 1))}
            >
              Soal berikutnya
            </Button>
          </div>
        </div>
      ) : (
        <ol className="space-y-4">
          {questions.map((question, idx) => (
            <li key={question.id}>
              <QuestionCard
                index={idx}
                total={totalQuestions}
                question={question}
                selectedOptionId={selectedAnswers[question.id]}
                onSelect={(optionId) => selectOption(question.id, optionId)}
              />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function QuestionCard({
  index,
  total,
  question,
  selectedOptionId,
  onSelect,
}: {
  index: number;
  total: number;
  question: CandidateAssessmentDetailDTO["questions"][number];
  selectedOptionId?: string;
  onSelect: (optionId: string) => void;
}) {
  return (
    <article className="rounded-[14px] border border-line bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-brand tabular-nums">
          Pertanyaan {index + 1} dari {total}
        </span>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-muted tabular-nums">
          {question.points} poin
        </span>
      </div>

      <p className="mt-4 whitespace-pre-line text-base font-semibold leading-relaxed text-foreground">
        {question.prompt}
      </p>

      <fieldset className="mt-4 space-y-2.5">
        <legend className="sr-only">Pilihan jawaban untuk pertanyaan {index + 1}</legend>
        {question.options.map((option, optIdx) => {
          const letter = String.fromCharCode(65 + optIdx);
          const isSelected = selectedOptionId === option.id;
          return (
            <label
              key={option.id}
              className={`flex min-h-11 items-start gap-3 rounded-[10px] border px-4 py-3 text-sm transition ${
                isSelected
                  ? "border-brand bg-brand-soft/60 text-foreground"
                  : "border-line bg-white text-foreground hover:border-control-border"
              }`}
            >
              <input
                type="radio"
                name={`candidate-question-${question.id}`}
                value={option.id}
                checked={isSelected}
                onChange={() => onSelect(option.id)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-brand"
              />
              <span className="font-semibold text-muted">{letter}.</span>
              <span className="min-w-0 flex-1 leading-relaxed">{option.label}</span>
            </label>
          );
        })}
      </fieldset>
    </article>
  );
}
