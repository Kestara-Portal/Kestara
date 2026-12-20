"use client";

import { Button } from "@/components/ui/button";
import { FormField, inputClasses, textareaClasses } from "@/components/ui/form-field";

import {
  OPTION_LABEL_MAX,
  QUESTION_EXPLANATION_MAX,
  QUESTION_OPTIONS_MAX,
  QUESTION_OPTIONS_MIN,
  QUESTION_POINTS_MAX,
  QUESTION_POINTS_MIN,
  QUESTION_PROMPT_MAX,
} from "../validations";

export interface QuestionOptionDraft {
  label: string;
  isCorrect: boolean;
}

export interface QuestionDraft {
  prompt: string;
  points: string;
  explanation: string;
  options: QuestionOptionDraft[];
}

export function createEmptyQuestionDraft(): QuestionDraft {
  return {
    prompt: "",
    points: "10",
    explanation: "",
    options: [
      { label: "", isCorrect: true },
      { label: "", isCorrect: false },
      { label: "", isCorrect: false },
      { label: "", isCorrect: false },
    ],
  };
}

function PlusIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 6h18" />
      <path d="M8 6V4h8v2" />
      <path d="M19 6l-1 14H6L5 6" />
    </svg>
  );
}

export function QuestionFields({
  idPrefix,
  question,
  onChange,
  fieldErrors,
  errorPrefix = "",
  radioGroupName,
}: {
  idPrefix: string;
  question: QuestionDraft;
  onChange: (next: QuestionDraft) => void;
  fieldErrors: Record<string, string>;
  errorPrefix?: string;
  radioGroupName: string;
}) {
  const promptError = fieldErrors[`${errorPrefix}prompt`];
  const pointsError = fieldErrors[`${errorPrefix}points`];
  const explanationError = fieldErrors[`${errorPrefix}explanation`];
  const optionsError = fieldErrors[`${errorPrefix}options`];

  function updateOption(optionIndex: number, patch: Partial<QuestionOptionDraft>) {
    const nextOptions = question.options.map((opt, idx) =>
      idx === optionIndex ? { ...opt, ...patch } : opt,
    );
    onChange({ ...question, options: nextOptions });
  }

  function selectCorrectOption(optionIndex: number) {
    const nextOptions = question.options.map((opt, idx) => ({
      ...opt,
      isCorrect: idx === optionIndex,
    }));
    onChange({ ...question, options: nextOptions });
  }

  function addOption() {
    if (question.options.length >= QUESTION_OPTIONS_MAX) return;
    onChange({
      ...question,
      options: [...question.options, { label: "", isCorrect: false }],
    });
  }

  function removeOption(optionIndex: number) {
    if (question.options.length <= QUESTION_OPTIONS_MIN) return;
    const removedWasCorrect = question.options[optionIndex]?.isCorrect ?? false;
    const remaining = question.options.filter((_, idx) => idx !== optionIndex);
    if (removedWasCorrect && remaining.length > 0) {
      remaining[0] = { ...remaining[0], isCorrect: true };
    }
    onChange({ ...question, options: remaining });
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
        <FormField
          id={`${idPrefix}-prompt`}
          label="Pertanyaan"
          required
          hint={`Tulis soal dengan jelas, maksimal ${QUESTION_PROMPT_MAX} karakter.`}
          error={promptError}
        >
          <textarea
            id={`${idPrefix}-prompt`}
            rows={3}
            className={textareaClasses}
            placeholder="Contoh: Metode apa yang paling efektif untuk mengukur kompleksitas waktu algoritma pencarian biner?"
            value={question.prompt}
            onChange={(event) => onChange({ ...question, prompt: event.target.value })}
            aria-invalid={Boolean(promptError)}
            aria-describedby={promptError ? `${idPrefix}-prompt-error` : `${idPrefix}-prompt-hint`}
          />
        </FormField>

        <FormField
          id={`${idPrefix}-points`}
          label="Bobot poin"
          required
          hint={`${QUESTION_POINTS_MIN}-${QUESTION_POINTS_MAX}`}
          error={pointsError}
        >
          <input
            id={`${idPrefix}-points`}
            type="text"
            inputMode="numeric"
            className={inputClasses}
            value={question.points}
            onChange={(event) => onChange({ ...question, points: event.target.value })}
            aria-invalid={Boolean(pointsError)}
            aria-describedby={pointsError ? `${idPrefix}-points-error` : `${idPrefix}-points-hint`}
          />
        </FormField>
      </div>

      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-medium text-foreground">
              Pilihan jawaban <span className="text-danger" aria-hidden="true">*</span>
            </p>
            <p className="text-xs text-muted">
              Pilih satu tombol radio sebagai kunci jawaban yang benar ({QUESTION_OPTIONS_MIN} sampai{" "}
              {QUESTION_OPTIONS_MAX} pilihan, maks. {OPTION_LABEL_MAX} karakter).
            </p>
          </div>
          {question.options.length < QUESTION_OPTIONS_MAX ? (
            <Button type="button" variant="secondary" size="sm" onClick={addOption}>
              <PlusIcon />
              Tambah pilihan
            </Button>
          ) : null}
        </div>

        {optionsError ? (
          <p role="alert" className="text-xs text-danger">
            {optionsError}
          </p>
        ) : null}

        <div className="space-y-2.5">
          {question.options.map((option, optionIndex) => {
            const optionId = `${idPrefix}-option-${optionIndex}`;
            const labelError = fieldErrors[`${errorPrefix}options.${optionIndex}.label`];
            const letter = String.fromCharCode(65 + optionIndex);
            return (
              <div key={optionId} className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <label
                    className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-[10px] border px-3 text-xs font-semibold transition ${
                      option.isCorrect
                        ? "border-brand bg-brand-soft text-brand-dark"
                        : "border-line bg-white text-muted hover:border-control-border"
                    }`}
                  >
                    <input
                      type="radio"
                      name={radioGroupName}
                      checked={option.isCorrect}
                      onChange={() => selectCorrectOption(optionIndex)}
                      aria-label={`Tandai pilihan ${letter} sebagai kunci jawaban benar`}
                      className="h-4 w-4 accent-brand"
                    />
                    <span>{letter} · Benar</span>
                  </label>

                  <div className="min-w-0 flex-1">
                    <label htmlFor={optionId} className="sr-only">
                      Teks pilihan {letter}
                    </label>
                    <input
                      id={optionId}
                      type="text"
                      className={inputClasses}
                      placeholder={`Isi pilihan ${letter}`}
                      value={option.label}
                      onChange={(event) => updateOption(optionIndex, { label: event.target.value })}
                      aria-invalid={Boolean(labelError)}
                      aria-describedby={labelError ? `${optionId}-error` : undefined}
                    />
                  </div>

                  {question.options.length > QUESTION_OPTIONS_MIN ? (
                    <button
                      type="button"
                      onClick={() => removeOption(optionIndex)}
                      aria-label={`Hapus pilihan ${letter}`}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[10px] border border-line bg-white text-muted transition hover:border-danger/40 hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      <TrashIcon />
                    </button>
                  ) : null}
                </div>
                {labelError ? (
                  <p id={`${optionId}-error`} role="alert" className="text-xs text-danger">
                    {labelError}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      <FormField
        id={`${idPrefix}-explanation`}
        label="Pembahasan kunci jawaban"
        hint={`Catatan standar penilaian untuk admin, maksimal ${QUESTION_EXPLANATION_MAX} karakter.`}
        error={explanationError}
      >
        <textarea
          id={`${idPrefix}-explanation`}
          rows={2}
          className={textareaClasses}
          placeholder="Opsional: jelaskan alasan jawaban benar."
          value={question.explanation}
          onChange={(event) => onChange({ ...question, explanation: event.target.value })}
          aria-invalid={Boolean(explanationError)}
          aria-describedby={
            explanationError ? `${idPrefix}-explanation-error` : `${idPrefix}-explanation-hint`
          }
        />
      </FormField>
    </div>
  );
}
