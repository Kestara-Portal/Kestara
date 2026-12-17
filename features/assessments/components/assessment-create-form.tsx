"use client";

import { useState, type FormEvent } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField, inputClasses, textareaClasses } from "@/components/ui/form-field";
import { zodFieldErrors } from "@/lib/validations/zod-helpers";

import { createAssessmentAction } from "../actions";
import {
  ASSESSMENT_SUGGESTED_CATEGORIES,
  type AssessmentInitialStatus,
} from "../dto";
import {
  ASSESSMENT_CATEGORY_MAX,
  ASSESSMENT_DESCRIPTION_MAX,
  ASSESSMENT_DURATION_MAX,
  ASSESSMENT_DURATION_MIN,
  ASSESSMENT_PASSING_SCORE_MAX,
  ASSESSMENT_PASSING_SCORE_MIN,
  ASSESSMENT_QUESTIONS_MAX,
  ASSESSMENT_SKILL_TAG_MAX,
  ASSESSMENT_TITLE_MAX,
  createAssessmentSchema,
} from "../validations";
import {
  QuestionFields,
  createEmptyQuestionDraft,
  type QuestionDraft,
} from "./question-fields";

type FormValues = {
  title: string;
  category: string;
  skillTag: string;
  description: string;
  durationMinutes: string;
  passingScore: string;
  status: AssessmentInitialStatus;
  questions: QuestionDraft[];
};

function createInitialValues(): FormValues {
  return {
    title: "",
    category: "",
    skillTag: "",
    description: "",
    durationMinutes: "",
    passingScore: "70",
    status: "draft",
    questions: [createEmptyQuestionDraft()],
  };
}

export function AssessmentCreateForm({
  onSuccess,
  onCancel,
}: {
  onSuccess: (message: string) => void;
  onCancel?: () => void;
}) {
  const [values, setValues] = useState<FormValues>(() => createInitialValues());
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function addQuestion() {
    if (values.questions.length >= ASSESSMENT_QUESTIONS_MAX) return;
    setValues((prev) => ({
      ...prev,
      questions: [...prev.questions, createEmptyQuestionDraft()],
    }));
  }

  function updateQuestion(index: number, next: QuestionDraft) {
    setValues((prev) => ({
      ...prev,
      questions: prev.questions.map((item, idx) => (idx === index ? next : item)),
    }));
  }

  function removeQuestion(index: number) {
    setValues((prev) => ({
      ...prev,
      questions: prev.questions.filter((_, idx) => idx !== index),
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setFeedback(null);

    const parsed = createAssessmentSchema.safeParse(values);
    if (!parsed.success) {
      setFieldErrors(zodFieldErrors(parsed.error));
      setFeedback("Periksa kembali data kategori tes dan bank soal Anda.");
      return;
    }

    setFieldErrors({});
    setPending(true);

    const result = await createAssessmentAction(parsed.data);
    setPending(false);

    if (!result.ok) {
      setFieldErrors(result.fieldErrors);
      setFeedback(result.message);
      return;
    }

    setValues(createInitialValues());
    onSuccess(result.message);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6" noValidate>
      {feedback ? <Alert tone="error">{feedback}</Alert> : null}

      <div className="space-y-4">
        <FormField
          id="assessment-title"
          label="Judul tes atau bank soal"
          required
          hint={`Maksimal ${ASSESSMENT_TITLE_MAX} karakter, misalnya Asesmen Fundamental SQL dan Relasi Data.`}
          error={fieldErrors.title}
        >
          <input
            id="assessment-title"
            type="text"
            className={inputClasses}
            placeholder="Contoh: Tes Kompetensi Dasar Analisis Data"
            value={values.title}
            onChange={(event) => setValues({ ...values, title: event.target.value })}
            aria-invalid={Boolean(fieldErrors.title)}
            aria-describedby={fieldErrors.title ? "assessment-title-error" : "assessment-title-hint"}
          />
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            id="assessment-category"
            label="Kategori tes kompetensi"
            required
            hint={`Pilih saran atau tulis kategori baru (maks. ${ASSESSMENT_CATEGORY_MAX} karakter).`}
            error={fieldErrors.category}
          >
            <input
              id="assessment-category"
              type="text"
              list="assessment-category-suggestions"
              className={inputClasses}
              placeholder="Contoh: Teknis"
              value={values.category}
              onChange={(event) => setValues({ ...values, category: event.target.value })}
              aria-invalid={Boolean(fieldErrors.category)}
              aria-describedby={
                fieldErrors.category ? "assessment-category-error" : "assessment-category-hint"
              }
            />
            <datalist id="assessment-category-suggestions">
              {ASSESSMENT_SUGGESTED_CATEGORIES.map((category) => (
                <option key={category} value={category} />
              ))}
            </datalist>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {ASSESSMENT_SUGGESTED_CATEGORIES.map((category) => (
                <button
                  key={category}
                  type="button"
                  onClick={() => setValues({ ...values, category })}
                  className={`min-h-8 rounded-full border px-2.5 text-xs font-medium transition ${
                    values.category === category
                      ? "border-brand bg-brand-soft text-brand-dark"
                      : "border-line bg-white text-muted hover:border-control-border hover:text-foreground"
                  }`}
                >
                  {category}
                </button>
              ))}
            </div>
          </FormField>

          <FormField
            id="assessment-skill-tag"
            label="Tag keterampilan"
            hint={`Boleh dikosongkan, maksimal ${ASSESSMENT_SKILL_TAG_MAX} karakter.`}
            error={fieldErrors.skillTag}
          >
            <input
              id="assessment-skill-tag"
              type="text"
              className={inputClasses}
              placeholder="Contoh: SQL, Komunikasi Bisnis"
              value={values.skillTag}
              onChange={(event) => setValues({ ...values, skillTag: event.target.value })}
              aria-invalid={Boolean(fieldErrors.skillTag)}
              aria-describedby={
                fieldErrors.skillTag ? "assessment-skill-tag-error" : "assessment-skill-tag-hint"
              }
            />
          </FormField>
        </div>

        <FormField
          id="assessment-description"
          label="Deskripsi & panduan standar pengujian"
          required
          hint={`Jelaskan cakupan kompetensi yang diukur, maksimal ${ASSESSMENT_DESCRIPTION_MAX} karakter.`}
          error={fieldErrors.description}
        >
          <textarea
            id="assessment-description"
            rows={3}
            className={textareaClasses}
            placeholder="Jelaskan materi yang diujikan dan tujuan pengukuran kemampuan pencari kerja."
            value={values.description}
            onChange={(event) => setValues({ ...values, description: event.target.value })}
            aria-invalid={Boolean(fieldErrors.description)}
            aria-describedby={
              fieldErrors.description
                ? "assessment-description-error"
                : "assessment-description-hint"
            }
          />
        </FormField>

        <div className="grid gap-4 sm:grid-cols-3">
          <FormField
            id="assessment-duration"
            label="Durasi tes (menit)"
            hint={`${ASSESSMENT_DURATION_MIN}-${ASSESSMENT_DURATION_MAX}, boleh kosong.`}
            error={fieldErrors.durationMinutes}
          >
            <input
              id="assessment-duration"
              type="text"
              inputMode="numeric"
              className={inputClasses}
              placeholder="Contoh: 30"
              value={values.durationMinutes}
              onChange={(event) => setValues({ ...values, durationMinutes: event.target.value })}
              aria-invalid={Boolean(fieldErrors.durationMinutes)}
              aria-describedby={
                fieldErrors.durationMinutes
                  ? "assessment-duration-error"
                  : "assessment-duration-hint"
              }
            />
          </FormField>

          <FormField
            id="assessment-passing-score"
            label="Skor minimum lulus"
            required
            hint={`${ASSESSMENT_PASSING_SCORE_MIN} sampai ${ASSESSMENT_PASSING_SCORE_MAX}.`}
            error={fieldErrors.passingScore}
          >
            <input
              id="assessment-passing-score"
              type="text"
              inputMode="numeric"
              className={inputClasses}
              value={values.passingScore}
              onChange={(event) => setValues({ ...values, passingScore: event.target.value })}
              aria-invalid={Boolean(fieldErrors.passingScore)}
              aria-describedby={
                fieldErrors.passingScore
                  ? "assessment-passing-score-error"
                  : "assessment-passing-score-hint"
              }
            />
          </FormField>

          <FormField
            id="assessment-status"
            label="Status awal"
            required
            hint="Terbitkan hanya jika minimal 1 soal valid sudah terisi."
            error={fieldErrors.status}
          >
            <select
              id="assessment-status"
              className={inputClasses}
              value={values.status}
              onChange={(event) =>
                setValues({ ...values, status: event.target.value as AssessmentInitialStatus })
              }
              aria-invalid={Boolean(fieldErrors.status)}
              aria-describedby={
                fieldErrors.status ? "assessment-status-error" : "assessment-status-hint"
              }
            >
              <option value="draft">Simpan sebagai Draf</option>
              <option value="published">Terbitkan Langsung</option>
            </select>
          </FormField>
        </div>
      </div>

      <section
        aria-labelledby="question-bank-builder-title"
        className="space-y-4 rounded-[14px] border border-line bg-slate-50/70 p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 id="question-bank-builder-title" className="text-base font-semibold text-foreground">
              Daftar Bank Soal ({values.questions.length})
            </h3>
            <p className="mt-0.5 text-xs text-muted">
              Anda dapat membuat kategori tes sebagai draf terlebih dahulu tanpa soal, atau langsung
              mengisi butir soal pilihan ganda beserta kunci jawabannya.
            </p>
          </div>
          {values.questions.length < ASSESSMENT_QUESTIONS_MAX ? (
            <Button type="button" variant="secondary" size="sm" onClick={addQuestion}>
              Tambah soal
            </Button>
          ) : null}
        </div>

        {fieldErrors.questions ? (
          <Alert tone="error">{fieldErrors.questions}</Alert>
        ) : null}

        {values.questions.length === 0 ? (
          <div className="rounded-[12px] border border-dashed border-control-border bg-white px-4 py-6 text-center">
            <p className="text-sm font-medium text-foreground">Belum ada butir soal pada formulir</p>
            <p className="mt-1 text-xs text-muted">
              Kategori tes akan tersimpan sebagai draf, dan soal bisa ditambahkan kapan saja.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {values.questions.map((question, index) => (
              <article
                key={index}
                className="rounded-[12px] border border-line bg-white p-4 sm:p-5"
              >
                <div className="mb-4 flex items-center justify-between gap-2 border-b border-line pb-3">
                  <span className="text-sm font-semibold text-foreground">
                    Soal #{index + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeQuestion(index)}
                    className="inline-flex min-h-9 items-center rounded-[10px] px-3 text-xs font-medium text-danger transition hover:bg-danger/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    Hapus soal
                  </button>
                </div>

                <QuestionFields
                  idPrefix={`question-${index}`}
                  question={question}
                  onChange={(next) => updateQuestion(index, next)}
                  fieldErrors={fieldErrors}
                  errorPrefix={`questions.${index}.`}
                  radioGroupName={`correct-option-q-${index}`}
                />
              </article>
            ))}
          </div>
        )}
      </section>

      <div className="flex flex-wrap justify-end gap-3">
        {onCancel ? (
          <Button type="button" variant="secondary" onClick={onCancel} disabled={pending}>
            Batal
          </Button>
        ) : null}
        <Button type="submit" loading={pending}>
          {pending
            ? "Menyimpan..."
            : values.status === "published"
              ? "Simpan & Terbitkan Tes"
              : "Simpan Kategori & Bank Soal"}
        </Button>
      </div>
    </form>
  );
}
